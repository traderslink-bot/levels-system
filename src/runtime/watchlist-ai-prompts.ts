import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

type Format = "simple" | "current";
type Prompt = { id: string; name: string; format: Format; text: string };
type Library = { revision: number; prompts: Prompt[]; defaults: Record<Format, string | null> };
export class WatchlistAiPrompts {
  constructor(private readonly path: string, private readonly builtIn: Record<Format, string>) {}
  private read(): Library {
    return existsSync(this.path) ? JSON.parse(readFileSync(this.path, "utf8")) :
      { revision: 0, prompts: [], defaults: { simple: null, current: null } };
  }
  selected(format: Format) {
    const library = this.read();
    return library.prompts.find(prompt => prompt.id === library.defaults[format] && prompt.format === format)?.text;
  }
  snapshot() { return { ...this.read(), builtIn: this.builtIn }; }
  update(body: Record<string, unknown>) {
    const library = this.read();
    if (body.revision !== library.revision || (body.format !== "simple" && body.format !== "current")) throw Error();
    const format = body.format;
    const at = library.prompts.findIndex(prompt => prompt.id === body.id && prompt.format === format);
    if (body.action === "save") {
      if (typeof body.name !== "string" || !body.name.trim() || body.name.length > 120 ||
          typeof body.text !== "string" || !body.text.trim() || body.text.length > 60000 || (body.id != null && at < 0)) throw Error();
      const prompt: Prompt = { id: at >= 0 ? library.prompts[at].id : randomUUID(), name: body.name.trim(), text: body.text, format };
      if (at >= 0) library.prompts[at] = prompt;
      else library.prompts.push(prompt);
    } else if (body.action === "select" && (body.id === null || at >= 0)) {
      library.defaults[format] = body.id === null ? null : library.prompts[at].id;
    } else if (body.action === "delete" && at >= 0) {
      if (library.defaults[format] === body.id) library.defaults[format] = null;
      library.prompts.splice(at, 1);
    } else throw Error();
    library.revision++;
    const temporary = `${this.path}.${randomUUID()}.tmp`;
    writeFileSync(temporary, JSON.stringify(library), { mode: 0o600 });
    renameSync(temporary, this.path);
    return this.snapshot();
  }
}
