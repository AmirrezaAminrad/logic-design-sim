// Translator for strings built outside React (store toasts, engine/IC/assembler errors).
// Workbench installs useLang()'s tf on every render; until then it fills English templates.
type TF = (key: string, params?: Record<string, string | number>) => string;

export const fill: TF = (k, p = {}) => Object.entries(p).reduce((s, [a, v]) => s.split(`{${a}}`).join(String(v)), k);

export let tf: TF = fill;
export const setTf = (f: TF) => { tf = f; };
