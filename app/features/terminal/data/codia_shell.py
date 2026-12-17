"""Terminal für Codia: echte Bash, wenn es eine gibt (Linux, macOS, Git Bash unter Windows), sonst eine kleine
eingebaute Bash ("Codia-Bash") mit den gängigen Befehlen.

Läuft über window.hubPy.run wie ein Python-Programm. Codia schickt jede Zeile über stdin, die Ausgabe kommt über
stdout/stderr zurück. Steuerzeichen zwischen Codia und diesem Skript (alle auf stderr):
  \x1c{json}\x1c                  Antwort an Codia (hello, Vervollständigung)
  \x1e<code>\x1f<cwd>\x1e          Eingabeaufforderung: letzter Exit-Code und aktueller Ordner (Pfad des Systems)
Eingaben von Codia, die mit \x1f beginnen, sind Befehle an dieses Skript:
  \x1fint                          Strg+C: laufendes Programm abbrechen
  \x1fcomp\x1f<wort>\x1f<ganze zeile>   Tab: Vorschläge für das Wort
"""
import fnmatch
import glob
import json
import os
import queue
import re
import shlex
import shutil
import signal
import subprocess
import sys
import threading
import time
from datetime import datetime

WIN = os.name == "nt"
OUT = sys.stdout.buffer
ERR = sys.stderr.buffer
LOCK = threading.Lock()
VERSION = 1


def err_write(b):
    with LOCK:
        ERR.write(b)
        ERR.flush()


def reply(obj):
    err_write(b"\x1c" + json.dumps(obj, ensure_ascii=False).encode("utf-8") + b"\x1c")


def prompt(code, cwd):
    err_write(("\x1e%s\x1f%s\x1e" % (code, cwd)).encode("utf-8"))


def venv_bin():
    # Python dieses Skripts ist das aus .venv (oder das des HUB): dessen Ordner kommt vorne in PATH
    d = os.path.dirname(os.path.abspath(sys.executable))
    return d


def base_env():
    env = dict(os.environ)
    env["PATH"] = venv_bin() + os.pathsep + env.get("PATH", "")
    if os.path.isfile(os.path.join(os.path.dirname(venv_bin()), "pyvenv.cfg")):
        env["VIRTUAL_ENV"] = os.path.dirname(venv_bin())
    env.setdefault("TERM", "dumb")
    env["PYTHONUNBUFFERED"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    env["CODIA_TERMINAL"] = "1"
    return env


def find_bash():
    if not WIN:
        return shutil.which("bash")
    cands = []
    for k in ("ProgramW6432", "ProgramFiles", "ProgramFiles(x86)"):
        if os.environ.get(k):
            cands.append(os.path.join(os.environ[k], "Git", "bin", "bash.exe"))
    if os.environ.get("LOCALAPPDATA"):
        cands.append(os.path.join(os.environ["LOCALAPPDATA"], "Programs", "Git", "bin", "bash.exe"))
    git = shutil.which("git")
    if git:  # ...\Git\cmd\git.exe → ...\Git\bin\bash.exe
        cands.append(os.path.join(os.path.dirname(os.path.dirname(git)), "bin", "bash.exe"))
    for c in cands:
        if os.path.isfile(c):
            return c
    w = shutil.which("bash")
    # C:\Windows\System32\bash.exe ist WSL: anderes Dateisystem und kann ohne Linux hängen bleiben
    if w and "system32" not in w.lower():
        return w
    return None


# ---------------- Prozesse abbrechen ----------------

def win_children(pid):
    import ctypes
    from ctypes import wintypes

    class PE(ctypes.Structure):
        _fields_ = [("dwSize", wintypes.DWORD), ("cntUsage", wintypes.DWORD), ("th32ProcessID", wintypes.DWORD),
                    ("th32DefaultHeapID", ctypes.c_void_p), ("th32ModuleID", wintypes.DWORD), ("cntThreads", wintypes.DWORD),
                    ("th32ParentProcessID", wintypes.DWORD), ("pcPriClassBase", ctypes.c_long), ("dwFlags", wintypes.DWORD),
                    ("szExeFile", ctypes.c_char * 260)]
    k = ctypes.windll.kernel32
    k.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    snap = k.CreateToolhelp32Snapshot(2, 0)
    out = []
    e = PE()
    e.dwSize = ctypes.sizeof(PE)
    ok = k.Process32First(snap, ctypes.byref(e))
    while ok:
        if e.th32ParentProcessID == pid:
            out.append(e.th32ProcessID)
        ok = k.Process32Next(snap, ctypes.byref(e))
    k.CloseHandle(snap)
    return out


def kill_tree(pid):
    if WIN:
        subprocess.call(["taskkill", "/T", "/F", "/PID", str(pid)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                        creationflags=0x08000000)
    else:
        try:
            os.killpg(pid, signal.SIGINT)
        except Exception:
            pass


# ---------------- Vervollständigung ----------------

def complete(cwd, word, line, commands):
    first = not line[: len(line) - len(word)].strip()
    w = os.path.expanduser(word) if word.startswith("~") else word
    base = os.path.join(cwd, w) if not os.path.isabs(w) else w
    d, pre = os.path.split(base)
    out = []
    try:
        for n in sorted(os.listdir(d or cwd), key=str.lower):
            if n.lower().startswith(pre.lower()) and (pre.startswith(".") or not n.startswith(".")):
                full = os.path.join(d or cwd, n)
                shown = word[: len(word) - len(pre)] + n
                out.append(shown + ("/" if os.path.isdir(full) else ""))
    except Exception:
        pass
    if first and "/" not in word and "\\" not in word:
        out = sorted({c for c in commands if c.startswith(word)}) + out
    return out[:200]


# ---------------- Ein Kind-Prozess, an den Eingaben gehen ----------------

class Child:
    """Gemeinsame Teile: stdin-Leser in einem eigenen Faden, damit Strg+C auch während eines Programms ankommt."""

    def __init__(self):
        self.lines = queue.Queue()
        self.proc = None  # Prozess, der gerade Eingaben bekommt
        threading.Thread(target=self.reader, daemon=True).start()

    def reader(self):
        raw = sys.stdin.buffer
        while True:
            b = raw.readline()
            if not b:
                self.lines.put(None)
                return
            if b.startswith(b"\x1f"):
                self.control(b[1:].rstrip(b"\r\n").decode("utf-8", "replace"))
                continue
            p = self.proc
            if p is not None and p.poll() is None and p.stdin:
                try:
                    p.stdin.write(b)
                    p.stdin.flush()
                    continue
                except Exception:
                    pass
            self.lines.put(b)

    def control(self, c):
        if c == "int":
            self.interrupt()
        elif c.startswith("comp\x1f"):
            parts = c.split("\x1f")
            word = parts[1] if len(parts) > 1 else ""
            line = parts[2] if len(parts) > 2 else word
            reply({"t": "comp", "word": word, "list": complete(self.cwd(), word, line, self.commands())})

    def commands(self):
        names = set()
        for d in os.environ.get("PATH", "").split(os.pathsep) + [venv_bin()]:
            try:
                for n in os.listdir(d):
                    if WIN:
                        m = re.match(r"(.+)\.(exe|bat|cmd)$", n, re.I)
                        if m:
                            names.add(m.group(1))
                    else:
                        names.add(n)
            except Exception:
                pass
            if len(names) > 4000:
                break
        return names


# ---------------- Echte Bash ----------------

class Bash(Child):
    def __init__(self, exe, cwd):
        self.exe = exe
        self.dir = cwd
        self.gitroot = os.path.dirname(os.path.dirname(exe)) if WIN else ""
        super().__init__()
        env = base_env()
        env["PS1"] = "\x1e$?\x1f$PWD\x1e"
        env["PS2"] = ""
        env["PROMPT_COMMAND"] = ""
        env["BASH_SILENCE_DEPRECATION_WARNING"] = "1"
        kw = {}
        if WIN:
            kw["creationflags"] = 0x08000000  # kein Konsolenfenster
            env["CHERE_INVOKING"] = "1"
            env["MSYS"] = env.get("MSYS", "") + " winsymlinks:nativestrict"
        else:
            kw["start_new_session"] = True
        self.proc = subprocess.Popen([exe, "--noprofile", "--norc", "--noediting", "-i"], cwd=cwd, env=env, stdin=subprocess.PIPE,
                                     stdout=None, stderr=subprocess.PIPE, bufsize=0, **kw)
        reply({"t": "hello", "shell": "bash", "exe": exe, "root": cwd, "v": VERSION})
        self.pump = threading.Thread(target=self.pump_err, daemon=True)
        self.pump.start()

    def native(self, p):
        if not WIN:
            return p
        m = re.match(r"^/([a-zA-Z])(/.*)?$", p)
        if m:
            return m.group(1).upper() + ":" + (m.group(2) or "/").replace("/", "\\")
        return os.path.normpath(self.gitroot + p.replace("/", "\\"))

    def cwd(self):
        return self.dir

    # stderr der Bash durchreichen, Eingabeaufforderung (PS1) erkennen und mit Pfad des Systems weitergeben
    def pump_err(self):
        buf = b""
        noise = re.compile(rb"^bash: (cannot set terminal process group|no job control in this shell).*\r?\n", re.M)
        while True:
            b = self.proc.stderr.read1(65536) if hasattr(self.proc.stderr, "read1") else os.read(self.proc.stderr.fileno(), 65536)
            if not b:
                if buf:
                    err_write(buf)
                return
            buf += b
            buf = noise.sub(b"", buf)
            while True:
                i = buf.find(b"\x1e")
                if i < 0:
                    # angefangene Zeile „bash: …“ zurückhalten, bis klar ist, ob es nur der Hinweis zur Jobsteuerung ist
                    if buf and not (buf.startswith(b"bash: ") and b"\n" not in buf and len(buf) < 200):
                        err_write(buf)
                        buf = b""
                    break
                j = buf.find(b"\x1e", i + 1)
                if j < 0:
                    if i:
                        err_write(buf[:i])
                        buf = buf[i:]
                    break
                if i:
                    err_write(buf[:i])
                code, _, pwd = buf[i + 1:j].decode("utf-8", "replace").partition("\x1f")
                self.dir = self.native(pwd) or self.dir
                prompt(code, self.dir)
                buf = buf[j + 1:]

    def interrupt(self):
        if WIN:
            for c in win_children(self.proc.pid):
                kill_tree(c)
        else:
            kill_tree(self.proc.pid)  # die Bash selbst ignoriert SIGINT

    def run(self):
        # Zeilen, die vor dem Start der Bash kamen, nachreichen; enden, wenn die Bash endet (exit) oder stdin zu ist
        while self.proc.poll() is None:
            try:
                b = self.lines.get(timeout=0.3)
            except queue.Empty:
                continue
            if b is None:
                break
            try:
                self.proc.stdin.write(b)
                self.proc.stdin.flush()
            except Exception:
                break
        try:
            self.proc.stdin.close()
        except Exception:
            pass
        code = self.proc.wait()
        self.pump.join(2)
        return code

    def commands(self):
        return super().commands() | {"cd", "echo", "export", "alias", "source", "history", "exit", "pwd", "type", "unset"}


# ---------------- Eingebaute Bash ----------------

class Stop(Exception):
    pass


class Mini(Child):
    BUILTINS = ("cd pwd ls ll cat echo printf mkdir rmdir rm touch cp mv head tail wc grep find tree sort uniq "
                "basename dirname export unset env printenv which type history exit help true false sleep date whoami "
                "clear source alias open").split()

    def __init__(self, cwd):
        self.dir = cwd
        self.vars = {"?": "0"}
        self.hist = []
        self.aliases = {"ll": "ls -l", "la": "ls -a"}
        self.woke = threading.Event()
        os.environ.update(base_env())
        super().__init__()
        reply({"t": "hello", "shell": "mini", "root": cwd, "v": VERSION})

    def cwd(self):
        return self.dir

    def commands(self):
        return super().commands() | set(self.BUILTINS)

    def interrupt(self):
        self.woke.set()
        p = self.proc
        if p is not None and p.poll() is None:
            kill_tree(p.pid)
            if not WIN:
                threading.Timer(1.0, lambda: p.poll() is None and p.kill()).start()

    # ----- Ein- und Ausgabe -----
    def out(self, s, f):
        if isinstance(s, str):
            s = s.encode("utf-8")
        f.write(s)

    def p(self, a):
        a = os.path.expanduser(a) if a.startswith("~") else a
        return os.path.normpath(os.path.join(self.dir, a))

    def run(self):
        prompt(0, self.dir)
        while True:
            b = self.lines.get()
            if b is None:
                return 0
            line = b.decode("utf-8", "replace").strip()
            code = 0
            if line:
                self.hist.append(line)
                try:
                    code = self.line(line)
                except Stop as e:
                    return int(e.args[0]) if e.args else 0
                except Exception as e:
                    err_write(("codia-bash: %s\n" % e).encode("utf-8"))
                    code = 1
                self.vars["?"] = str(code)
            OUT.flush()
            prompt(code, self.dir)

    # Variablen ($HOME, ${X}, $?) außerhalb von '…' ersetzen
    def expand_vars(self, s):
        out, i, q = [], 0, None
        while i < len(s):
            c = s[i]
            if c == "'" and q != '"':
                q = None if q == "'" else "'"
            elif c == '"' and q != "'":
                q = None if q == '"' else '"'
            elif c == "$" and q != "'":
                m = re.match(r"\$(\{(\w+|\?)\}|(\w+|\?))", s[i:])
                if m:
                    n = m.group(2) or m.group(3)
                    out.append(self.vars.get(n, os.environ.get(n, "")))
                    i += len(m.group(0))
                    continue
            out.append(c)
            i += 1
        return "".join(out)

    def tokens(self, s):
        lx = shlex.shlex(self.expand_vars(s), posix=True, punctuation_chars=";&|<>")
        lx.whitespace_split = True
        if WIN:
            lx.escape = ""  # Pfade wie C:\Users
        lx.commenters = "#"
        return list(lx)

    def line(self, s):
        toks = self.tokens(s)
        # in Befehlsketten aufteilen: a && b || c ; d
        code, op, cur = 0, None, []
        for t in toks + [";"]:
            if t in ("&&", "||", ";", "&"):
                if cur and (op is None or op == ";" or op == "&" or (op == "&&" and code == 0) or (op == "||" and code != 0)):
                    code = self.pipeline(cur)
                cur, op = [], t
            else:
                cur.append(t)
        return code

    def pipeline(self, toks):
        stages, cur = [], []
        for t in toks:
            if t == "|":
                stages.append(cur)
                cur = []
            else:
                cur.append(t)
        stages.append(cur)
        data = None
        code = 0
        for k, st in enumerate(stages):
            last = k == len(stages) - 1
            args, rin, rout, app = [], None, None, False
            it = iter(st)
            for t in it:
                if t in (">", ">>") and args and args[-1] == "2":
                    args.pop()  # 2> datei: Fehler gehen weiter ins Terminal
                    open(self.p(next(it, "")), "ab" if t == ">>" else "wb").close()
                elif t in (">", ">>"):
                    rout, app = next(it, None), t == ">>"
                elif t == "<":
                    rin = next(it, None)
                elif t == ">&":
                    next(it, None)  # 2>&1
                    if args and args[-1] == "2":
                        args.pop()
                else:
                    args.append(t)
            args = self.globs(self.alias(args))
            if rin:
                with open(self.p(rin), "rb") as f:
                    data = f.read()
            if not args:
                continue
            capture = not last or rout is not None
            code, res = self.cmd(args, data, capture)
            data = res
            if rout is not None:
                with open(self.p(rout), "ab" if app else "wb") as f:
                    f.write(res or b"")
        return code

    def alias(self, args):
        if args and args[0] in self.aliases:
            return self.tokens(self.aliases[args[0]]) + args[1:]
        return args

    def globs(self, args):
        out = []
        for a in args:
            if any(c in a for c in "*?[") and not a.startswith("-"):
                hits = sorted(glob.glob(self.p(a)))
                if hits:
                    rel = not os.path.isabs(os.path.expanduser(a))
                    out += [os.path.relpath(h, self.dir) if rel else h for h in hits]
                    continue
            out.append(a)
        return out

    # ----- Befehle -----
    def cmd(self, args, data, capture):
        name = args[0]
        if re.match(r"^\w+=", name) and len(args) == 1:
            k, v = name.split("=", 1)
            self.vars[k] = v
            return 0, b""
        fn = getattr(self, "b_" + name, None)
        if fn is not None:
            import io
            buf = io.BytesIO()
            try:
                code = fn(args[1:], data, buf) or 0
            except FileNotFoundError as e:
                err_write(("%s: %s: Datei oder Ordner nicht gefunden\n" % (name, e.filename and os.path.basename(e.filename) or e)).encode("utf-8"))
                code = 1
            except IsADirectoryError as e:
                err_write(("%s: %s: ist ein Ordner\n" % (name, os.path.basename(e.filename or ""))).encode("utf-8"))
                code = 1
            except PermissionError as e:
                err_write(("%s: keine Berechtigung: %s\n" % (name, e.filename or e)).encode("utf-8"))
                code = 1
            res = buf.getvalue()
            if not capture:
                OUT.write(res)
                OUT.flush()
            return code, res
        return self.external(args, data, capture)

    def external(self, args, data, capture):
        exe = shutil.which(args[0], path=os.environ.get("PATH")) if not os.path.dirname(args[0]) else self.p(args[0])
        kw = {"cwd": self.dir, "env": os.environ.copy()}
        if WIN:
            kw["creationflags"] = 0x08000000
            if not exe:
                # dir, type, ver … gibt es nur in cmd
                cmdline = subprocess.list2cmdline(args)
                argv, kw["shell"] = cmdline, True
            elif exe.lower().endswith((".bat", ".cmd")):
                argv, kw["shell"] = subprocess.list2cmdline([exe] + args[1:]), True
            else:
                argv = [exe] + args[1:]
        else:
            if not exe:
                err_write(("%s: Befehl nicht gefunden\n" % args[0]).encode("utf-8"))
                return 127, b""
            argv = [exe] + args[1:]
            kw["start_new_session"] = True
        try:
            p = subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE if capture else None, stderr=None, bufsize=0, **kw)
        except OSError as e:
            err_write(("%s: %s\n" % (args[0], e.strerror or e)).encode("utf-8"))
            return 126, b""
        if data is not None:
            # Eingabe aus der Pipe, danach stdin schließen
            def feed():
                try:
                    p.stdin.write(data)
                    p.stdin.close()
                except Exception:
                    pass
            threading.Thread(target=feed, daemon=True).start()
        else:
            self.proc = p
        res = p.stdout.read() if capture else None
        code = p.wait()
        self.proc = None
        try:
            p.stdin.close()
        except Exception:
            pass
        return code, res

    def text(self, files, data, name):
        if not files:
            return [(None, (data or b"").decode("utf-8", "replace"))]
        out = []
        for f in files:
            with open(self.p(f), "rb") as h:
                out.append((f, h.read().decode("utf-8", "replace")))
        return out

    @staticmethod
    def opts(args, flags=""):
        o, rest, n = set(), [], None
        it = iter(args)
        for a in it:
            if a == "-n" and "n" in flags:
                n = int(next(it, "10"))
            elif re.match(r"^-\d+$", a) and "n" in flags:
                n = int(a[1:])
            elif a.startswith("-") and len(a) > 1 and a != "--" and not rest:
                o |= set(a[1:].lstrip("-")) if not a.startswith("--") else {a[2:]}
            else:
                rest.append(a)
        return o, rest, n

    def b_cd(self, a, d, f):
        t = a[0] if a else os.path.expanduser("~")
        if t == "-":
            t = self.vars.get("OLDPWD", self.dir)
        p = self.p(t)
        if not os.path.isdir(p):
            err_write(("cd: %s: Ordner nicht gefunden\n" % t).encode("utf-8"))
            return 1
        self.vars["OLDPWD"] = self.dir
        self.dir = p
        os.environ["PWD"] = p

    def b_pwd(self, a, d, f):
        self.out(self.dir + "\n", f)

    def b_ls(self, a, d, f):
        o, rest, _ = self.opts(a)
        rest = rest or ["."]
        many = len(rest) > 1
        code = 0
        for i, r in enumerate(rest):
            p = self.p(r)
            if not os.path.exists(p):
                err_write(("ls: %s: Datei oder Ordner nicht gefunden\n" % r).encode("utf-8"))
                code = 2
                continue
            names = sorted(os.listdir(p), key=str.lower) if os.path.isdir(p) else [os.path.basename(p)]
            base = p if os.path.isdir(p) else os.path.dirname(p)
            if "a" not in o and "A" not in o:
                names = [n for n in names if not n.startswith(".")]
            if many:
                self.out(("\n" if i else "") + r + ":\n", f)
            if "l" in o:
                for n in names:
                    st = os.stat(os.path.join(base, n))
                    isd = os.path.isdir(os.path.join(base, n))
                    size = self.human(st.st_size) if "h" in o else str(st.st_size)
                    self.out("%s %8s %s %s\n" % ("d" if isd else "-", size, datetime.fromtimestamp(st.st_mtime).strftime("%d.%m.%Y %H:%M"),
                                                 self.color(n, isd)), f)
            else:
                items = [self.color(n, os.path.isdir(os.path.join(base, n))) for n in names]
                self.out(("\n" if "1" in o else "  ").join(items) + ("\n" if items else ""), f)
        return code

    @staticmethod
    def human(n):
        for u in ("B", "K", "M", "G"):
            if n < 1024:
                return ("%d%s" if u == "B" else "%.1f%s") % (n, u)
            n /= 1024
        return "%.1fT" % n

    @staticmethod
    def color(n, isd):
        if isd:
            return "\x1b[1;34m" + n + "/\x1b[0m"
        if n.endswith((".py", ".pyw")):
            return "\x1b[33m" + n + "\x1b[0m"
        return n

    def b_ll(self, a, d, f):
        return self.b_ls(["-l"] + a, d, f)

    def b_cat(self, a, d, f):
        o, rest, _ = self.opts(a)
        for name, t in self.text(rest, d, "cat"):
            if "n" in o:
                t = "".join("%6d\t%s" % (i + 1, l) for i, l in enumerate(t.splitlines(True)))
            self.out(t, f)

    def b_echo(self, a, d, f):
        nl = True
        esc_ = False
        while a and a[0] in ("-n", "-e", "-ne", "-en"):
            nl = nl and "n" not in a[0]
            esc_ = esc_ or "e" in a[0]
            a = a[1:]
        s = " ".join(a)
        if esc_:
            s = s.encode("utf-8").decode("unicode_escape").encode("latin-1", "replace").decode("utf-8", "replace")
        self.out(s + ("\n" if nl else ""), f)

    def b_printf(self, a, d, f):
        if not a:
            return 1
        fmt = a[0].encode("utf-8").decode("unicode_escape")
        try:
            self.out(fmt % tuple(a[1:]) if "%" in fmt else fmt, f)
        except TypeError:
            self.out(fmt, f)

    def b_mkdir(self, a, d, f):
        o, rest, _ = self.opts(a)
        for r in rest:
            if "p" in o:
                os.makedirs(self.p(r), exist_ok=True)
            else:
                os.mkdir(self.p(r))

    def b_rmdir(self, a, d, f):
        for r in a:
            os.rmdir(self.p(r))

    def b_rm(self, a, d, f):
        o, rest, _ = self.opts(a)
        code = 0
        for r in rest:
            p = self.p(r)
            if os.path.isdir(p) and not os.path.islink(p):
                if "r" in o or "R" in o:
                    shutil.rmtree(p)
                else:
                    err_write(("rm: %s: ist ein Ordner (rm -r zum Löschen)\n" % r).encode("utf-8"))
                    code = 1
            elif os.path.lexists(p):
                os.remove(p)
            elif "f" not in o:
                err_write(("rm: %s: Datei oder Ordner nicht gefunden\n" % r).encode("utf-8"))
                code = 1
        return code

    def b_touch(self, a, d, f):
        for r in a:
            p = self.p(r)
            with open(p, "ab"):
                pass
            os.utime(p, None)

    def b_cp(self, a, d, f):
        o, rest, _ = self.opts(a)
        if len(rest) < 2:
            err_write(b"cp: Quelle und Ziel angeben\n")
            return 1
        dst = self.p(rest[-1])
        for r in rest[:-1]:
            s = self.p(r)
            t = os.path.join(dst, os.path.basename(s)) if os.path.isdir(dst) else dst
            if os.path.isdir(s):
                if "r" not in o and "R" not in o:
                    err_write(("cp: %s ist ein Ordner (cp -r)\n" % r).encode("utf-8"))
                    return 1
                shutil.copytree(s, t, dirs_exist_ok=True)
            else:
                shutil.copy2(s, t)

    def b_mv(self, a, d, f):
        o, rest, _ = self.opts(a)
        if len(rest) < 2:
            err_write(b"mv: Quelle und Ziel angeben\n")
            return 1
        dst = self.p(rest[-1])
        for r in rest[:-1]:
            s = self.p(r)
            shutil.move(s, os.path.join(dst, os.path.basename(s)) if os.path.isdir(dst) else dst)

    def b_head(self, a, d, f, tail=False):
        o, rest, n = self.opts(a, "n")
        n = 10 if n is None else n
        for name, t in self.text(rest, d, "head"):
            if len(rest) > 1:
                self.out("==> %s <==\n" % name, f)
            ls = t.splitlines(True)
            self.out("".join(ls[-n:] if tail and n else ls[:n]), f)

    def b_tail(self, a, d, f):
        return self.b_head(a, d, f, True)

    def b_wc(self, a, d, f):
        o, rest, _ = self.opts(a)
        for name, t in self.text(rest, d, "wc"):
            vals = []
            if not o or "l" in o:
                vals.append(t.count("\n"))
            if not o or "w" in o:
                vals.append(len(t.split()))
            if not o or "c" in o or "m" in o:
                vals.append(len(t.encode("utf-8")) if "c" in o or not o else len(t))
            self.out(" ".join("%7d" % v for v in vals) + (" " + name if name else "") + "\n", f)

    def b_grep(self, a, d, f):
        o, rest, _ = self.opts(a)
        if not rest:
            err_write(b"grep: Suchmuster fehlt\n")
            return 2
        pat = re.compile(rest[0] if "F" not in o else re.escape(rest[0]), re.I if "i" in o else 0)
        files = rest[1:]
        if "r" in o or "R" in o:
            fl = []
            for r in files or ["."]:
                p = self.p(r)
                if os.path.isdir(p):
                    for dp, dn, fn in os.walk(p):
                        dn[:] = [x for x in dn if not x.startswith(".") and x != "__pycache__"]
                        fl += [os.path.relpath(os.path.join(dp, x), self.dir) for x in fn]
                else:
                    fl.append(r)
            files = fl
        found = 0
        for name, t in self.text(files, d, "grep"):
            cnt = 0
            for i, l in enumerate(t.splitlines()):
                hit = bool(pat.search(l)) != ("v" in o)
                if not hit:
                    continue
                cnt += 1
                found += 1
                if "c" in o or "l" in o:
                    continue
                shown = l if "v" in o else pat.sub(lambda m: "\x1b[1;31m" + m.group(0) + "\x1b[0m", l)
                pre = ("\x1b[35m" + name + "\x1b[0m:" if name and len(files) > 1 else "") + ("\x1b[32m%d\x1b[0m:" % (i + 1) if "n" in o else "")
                self.out(pre + shown + "\n", f)
            if "c" in o:
                self.out((name + ":" if name and len(files) > 1 else "") + str(cnt) + "\n", f)
            elif "l" in o and cnt:
                self.out(name + "\n", f)
        return 0 if found else 1

    def b_find(self, a, d, f):
        start = a[0] if a and not a[0].startswith("-") else "."
        rest = a[1:] if a and not a[0].startswith("-") else a
        pat, typ = None, None
        it = iter(rest)
        for t in it:
            if t in ("-name", "-iname"):
                pat = (next(it, "*"), t == "-iname")
            elif t == "-type":
                typ = next(it, None)
        root = self.p(start)
        for dp, dn, fn in os.walk(root):
            dn.sort()
            for n, isd in [(x, True) for x in dn] + [(x, False) for x in sorted(fn)]:
                if typ == "f" and isd or typ == "d" and not isd:
                    continue
                if pat and not (fnmatch.fnmatch(n.lower(), pat[0].lower()) if pat[1] else fnmatch.fnmatchcase(n, pat[0])):
                    continue
                rel = os.path.join(start, os.path.relpath(os.path.join(dp, n), root))
                self.out(rel.replace("\\", "/") + "\n", f)

    def b_tree(self, a, d, f):
        root = self.p(a[0] if a else ".")
        self.out(self.color(os.path.basename(root) or root, True) + "\n", f)

        def walk(p, pre, depth):
            try:
                names = sorted((n for n in os.listdir(p) if not n.startswith(".") and n != "__pycache__"), key=str.lower)
            except Exception:
                return
            for i, n in enumerate(names):
                last = i == len(names) - 1
                full = os.path.join(p, n)
                isd = os.path.isdir(full)
                self.out(pre + ("└── " if last else "├── ") + self.color(n, isd) + "\n", f)
                if isd and depth < 6:
                    walk(full, pre + ("    " if last else "│   "), depth + 1)
        walk(root, "", 0)

    def b_sort(self, a, d, f):
        o, rest, _ = self.opts(a)
        ls = [l for _, t in self.text(rest, d, "sort") for l in t.splitlines()]
        key = (lambda s: float(re.match(r"\s*(-?\d+(\.\d+)?)", s).group(1)) if re.match(r"\s*-?\d", s) else 0) if "n" in o else None
        ls.sort(key=key, reverse="r" in o)
        if "u" in o:
            ls = list(dict.fromkeys(ls))
        self.out("".join(l + "\n" for l in ls), f)

    def b_uniq(self, a, d, f):
        o, rest, _ = self.opts(a)
        prev, n, out = None, 0, []
        for l in [l for _, t in self.text(rest, d, "uniq") for l in t.splitlines()] + [None]:
            if l == prev:
                n += 1
                continue
            if prev is not None:
                out.append(("%7d " % n if "c" in o else "") + prev + "\n")
            prev, n = l, 1
        self.out("".join(out), f)

    def b_basename(self, a, d, f):
        self.out(os.path.basename(a[0].rstrip("/\\")) + "\n" if a else "\n", f)

    def b_dirname(self, a, d, f):
        self.out((os.path.dirname(a[0].rstrip("/\\")) or ".") + "\n" if a else ".\n", f)

    def b_export(self, a, d, f):
        if not a:
            for k in sorted(os.environ):
                self.out("declare -x %s=\"%s\"\n" % (k, os.environ[k]), f)
        for x in a:
            k, _, v = x.partition("=")
            os.environ[k] = v if _ else self.vars.get(k, os.environ.get(k, ""))

    def b_unset(self, a, d, f):
        for k in a:
            self.vars.pop(k, None)
            os.environ.pop(k, None)

    def b_env(self, a, d, f):
        self.out("".join("%s=%s\n" % (k, v) for k, v in sorted(os.environ.items())), f)

    def b_printenv(self, a, d, f):
        if a:
            self.out("".join(os.environ.get(k, "") + "\n" for k in a), f)
        else:
            self.b_env(a, d, f)

    def b_which(self, a, d, f):
        code = 0
        for n in a:
            if hasattr(self, "b_" + n):
                self.out("%s: eingebauter Befehl\n" % n, f)
            elif shutil.which(n):
                self.out(shutil.which(n) + "\n", f)
            else:
                code = 1
        return code

    def b_type(self, a, d, f):
        return self.b_which(a, d, f)

    def b_history(self, a, d, f):
        self.out("".join("%5d  %s\n" % (i + 1, h) for i, h in enumerate(self.hist[-500:])), f)

    def b_alias(self, a, d, f):
        if not a:
            self.out("".join("alias %s='%s'\n" % kv for kv in sorted(self.aliases.items())), f)
        for x in a:
            k, _, v = x.partition("=")
            if _:
                self.aliases[k] = v

    def b_source(self, a, d, f):
        code = 0
        for _, t in self.text(a[:1], None, "source"):
            for l in t.splitlines():
                if l.strip() and not l.strip().startswith("#"):
                    code = self.line(l)
        return code

    def b_exit(self, a, d, f):
        raise Stop(int(a[0]) if a and a[0].isdigit() else 0)

    def b_true(self, a, d, f):
        return 0

    def b_false(self, a, d, f):
        return 1

    def b_sleep(self, a, d, f):
        self.woke.clear()
        if self.woke.wait(float(a[0]) if a else 1):
            return 130

    def b_date(self, a, d, f):
        self.out(datetime.now().strftime("%a %d. %b %Y %H:%M:%S") + "\n", f)

    def b_whoami(self, a, d, f):
        import getpass
        self.out(getpass.getuser() + "\n", f)

    def b_open(self, a, d, f):
        for r in a:
            p = self.p(r)
            if WIN:
                os.startfile(p)
            else:
                subprocess.Popen(["open" if sys.platform == "darwin" else "xdg-open", p])

    def b_help(self, a, d, f):
        self.out(
            "\x1b[1mCodia-Bash\x1b[0m – eine kleine Bash, weil auf diesem PC keine echte gefunden wurde.\n"
            "Mit Git für Windows (git-scm.com) nutzt das Terminal automatisch die echte Bash.\n\n"
            "Eingebaut: " + ", ".join(sorted(set(self.BUILTINS) - {"clear"})) + "\n"
            "Dazu: Pipes (|), Umleitungen (> >> <), Ketten (&& || ;), Variablen ($HOME, $?), * und ?.\n"
            "Alle anderen Befehle (python, pip, git …) laufen als Programme, unter Windows auch die Befehle von cmd.\n"
            "Codia: codia <datei> öffnet eine Datei im Editor, clear leert das Terminal, Strg+C bricht ab.\n", f)


def main():
    a = sys.argv[1:]
    mini = "--mini" in a
    cwd = os.getcwd()
    if "--cwd" in a:
        c = a[a.index("--cwd") + 1]
        if os.path.isdir(c):
            cwd = c
    exe = None if mini else find_bash()
    sh = Bash(exe, cwd) if exe else Mini(cwd)
    code = sh.run()
    with LOCK:
        OUT.flush()
        ERR.flush()
    os._exit(code if isinstance(code, int) else 0)  # der Lesefaden hängt an stdin, deshalb hart beenden


if __name__ == "__main__":
    main()
