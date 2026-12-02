// Pure stash logic: no pi imports, Node stdlib only, so it can be unit tested.
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";

export const IMAGE_EXTS = ["png", "jpg", "jpeg", "gif", "webp"];
export const TRASH = ".trash";
export const TRASH_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

export interface ImageRef { start: number; end: number; raw: string; fsPath: string }

export interface StashInfo { name: string; dir: string; createdAt: Date; slug: string; imageCount: number }

export interface SaveResult { name: string; dir: string; imageCount: number }

export interface PopResult { text: string; missing: Array<string> }

const escapeRe = (s: string) => s.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
const imageFileRe = new RegExp(`^image-.*\\.(${IMAGE_EXTS.join("|")})$`, "i");

export function defaultTempRoots(): Array<string> {
  const roots = [tmpdir()];

  try { roots.push(realpathSync(tmpdir())); } catch {
    // tmpdir() is already in roots unresolved; a folder that cannot be resolved has no real path to add.
  }

  roots.push("/tmp", "/private/tmp", "/var/folders", "/private/var/folders");

  return [...new Set(roots.map((r) => r.replace(/\/+$/, "")))];
}

export function findImagePaths(text: string, roots: Array<string>): Array<ImageRef> {
  const alt = [...roots].sort((a, b) => b.length - a.length).map(escapeRe).join("|");
  const startRe = new RegExp(String.raw`(?<=^|[\s"'(\[<@=:,])(?:${alt})/`, "gm");
  const endRe = /\.(?:png|jpe?g|gif|webp)(?=$|[\s"'),;\]>])/gim;
  const refs: Array<ImageRef> = [];
  let m: RegExpExecArray | null;

  while ((m = startRe.exec(text))) {
    const start = m.index;
    let lineEnd = text.indexOf("\n", start);

    if (lineEnd < 0) {lineEnd = text.length;}

    endRe.lastIndex = start;
    let e: RegExpExecArray | null;

    // Shortest existing ending wins, so a wrong candidate cannot swallow a later real path.
    while ((e = endRe.exec(text)) && e.index + e[0].length <= lineEnd) {
      const end = e.index + e[0].length;
      const raw = text.slice(start, end);
      const fsPath = raw.replaceAll(/\\(.)/g, "$1");

      if (statSync(fsPath, { throwIfNoEntry: false })?.isFile()) {
        refs.push({ start, end, raw, fsPath });
        startRe.lastIndex = end;
        break;
      }
    }
  }

  return refs;
}

export function slugify(text: string): string {
  const words = text.toLowerCase().replaceAll(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  let slug = words.slice(0, 6).join("-");

  if (slug.length > 40) {
    const cut = slug.slice(0, 41).lastIndexOf("-");
    slug = cut > 0 ? slug.slice(0, cut) : slug.slice(0, 40);
  }

  return slug || "draft";
}

const padNumber = (n: number, w = 2) => String(n).padStart(w, "0");

export function stampName(now: Date): string {
  return `${padNumber(now.getFullYear(), 4)}${padNumber(now.getMonth() + 1)}${padNumber(now.getDate())}-${padNumber(now.getHours())}${padNumber(now.getMinutes())}${padNumber(now.getSeconds())}`;
}

export function saveStash(root: string, text: string, now: Date, roots: Array<string>): SaveResult {
  mkdirSync(root, { recursive: true });
  const refs = findImagePaths(text, [...roots, root]);
  let forSlug = text;

  for (const r of [...refs].reverse()) {forSlug = forSlug.slice(0, r.start) + " " + forSlug.slice(r.end);}

  const base = `${stampName(now)}-${slugify(forSlug)}`;
  let name = base;

  for (let n = 2; existsSync(join(root, name)); n++) {name = `${base}-${n}`;}

  const dir = join(root, name);
  mkdirSync(dir);

  const copies = new Map<string, string | undefined>();

  for (const r of refs) {
    if (copies.has(r.fsPath)) {continue;}

    const dest = join(dir, `image-${copies.size + 1}${extname(r.fsPath).toLowerCase()}`);

    try { copyFileSync(r.fsPath, dest); copies.set(r.fsPath, dest); } catch { copies.set(r.fsPath, undefined); }
  }

  let out = "";
  let last = 0;

  for (const r of refs) {
    out += text.slice(last, r.start) + (copies.get(r.fsPath) ?? r.raw);
    last = r.end;
  }

  out += text.slice(last);
  writeFileSync(join(dir, "prompt.md"), out); // last, so a failure never leaves a half stash that lists

  return { name, dir, imageCount: [...copies.values()].filter(Boolean).length };
}

export function listStashes(root: string): Array<StashInfo> {
  if (!existsSync(root)) {return [];}

  const out: Array<StashInfo> = [];

  for (const ent of readdirSync(root, { withFileTypes: true })) {
    const m = ent.isDirectory() && /^(\d{8})-(\d{6})-(.+)$/.exec(ent.name);
    const dir = join(root, ent.name);

    if (!m || !existsSync(join(dir, "prompt.md"))) {continue;}

    const [d, t] = [m[1], m[2]];
    const createdAt = new Date(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), +t.slice(0, 2), +t.slice(2, 4), +t.slice(4, 6));
    const imageCount = readdirSync(dir).filter((f) => imageFileRe.test(f)).length;
    out.push({ name: ent.name, dir, createdAt, slug: m[3], imageCount });
  }

  return out.sort((a, b) => (a.name < b.name ? 1 : -1));
}

export function moveToTrash(root: string, name: string, now: Date): string {
  const dest = join(root, TRASH, name);
  mkdirSync(join(root, TRASH), { recursive: true });
  rmSync(dest, { recursive: true, force: true });
  renameSync(join(root, name), dest);
  utimesSync(dest, now, now); // the 3-day clock starts at the pop, not at creation

  return dest;
}

export function popStash(root: string, name: string, now: Date): PopResult {
  const dest = moveToTrash(root, name, now);

  const text = readFileSync(join(dest, "prompt.md"), "utf8")
    .split(join(root, name) + "/").join(dest + "/");

  const found = text.match(new RegExp(escapeRe(dest + "/") + String.raw`image-\d+\.[a-z]+`, "gi")) ?? [];

  return { text, missing: [...new Set(found)].filter((p) => !existsSync(p)) };
}

export function dropStash(root: string, name: string, now: Date): void {
  moveToTrash(root, name, now);
}

export function pruneTrash(root: string, now: Date, maxAgeMs = TRASH_MAX_AGE_MS): number {
  const trash = join(root, TRASH);

  if (!existsSync(trash)) {return 0;}

  let removed = 0;

  for (const name of readdirSync(trash)) {
    const p = join(trash, name);

    if (now.getTime() - statSync(p).mtimeMs > maxAgeMs) { rmSync(p, { recursive: true, force: true }); removed++; }
  }

  return removed;
}

export function formatAge(createdAt: Date, now: Date): string {
  const s = Math.max(0, Math.floor((now.getTime() - createdAt.getTime()) / 1000));

  if (s < 60) {return "just now";}

  if (s < 3600) {return `${Math.floor(s / 60)}m`;}

  if (s < 86_400) {return `${Math.floor(s / 3600)}h`;}

  return `${Math.floor(s / 86_400)}d`;
}
