// Mesclagem em três vias para quando dois aparelhos (ou dois técnicos da equipe) editam ao mesmo tempo.
// base = última versão que este aparelho sincronizou; local = como está aqui; remoto = como está na nuvem.
// Regra: valem as mudanças dos dois lados. Se os dois mexeram no MESMO campo do MESMO registro, vale este aparelho.

type Obj = Record<string, unknown>
type Reg = Obj & { id?: string }

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Campo a campo: parte do remoto e aplica só os campos que mudaram aqui desde a base. */
function mesclarObjeto(base: Obj | undefined, local: Obj, remoto: Obj): Obj {
  const out: Obj = { ...remoto }
  const b = base ?? {}
  for (const k of new Set([...Object.keys(local), ...Object.keys(b)])) {
    if (igual(local[k], b[k])) continue
    if (k in local) out[k] = local[k]
    else delete out[k]
  }
  return out
}

function mesclarLista(base: Reg[], local: Reg[], remoto: Reg[]): Reg[] {
  const B = new Map(base.map((r) => [r.id, r]))
  const L = new Map(local.map((r) => [r.id, r]))
  const R = new Map(remoto.map((r) => [r.id, r]))
  const res = new Map<unknown, Reg>(remoto.map((r) => [r.id, r]))
  const novosAqui: Reg[] = []
  for (const [id, x] of L) {
    const b = B.get(id)
    if (!b) {
      if (R.has(id)) res.set(id, mesclarObjeto(undefined, x, R.get(id)!) as Reg)
      else novosAqui.push(x)
    } else if (!igual(x, b)) {
      // alterado aqui: aplica os campos mudados sobre o remoto (ou devolve, se o outro lado apagou)
      res.set(id, (R.has(id) ? mesclarObjeto(b, x, R.get(id)!) : x) as Reg)
    }
  }
  for (const id of B.keys()) if (!L.has(id)) res.delete(id) // apagado aqui
  // registros novos ficam no topo, como o app faz
  return [...novosAqui, ...[...res.values()].filter((r) => !novosAqui.includes(r))]
}

/** Mescla dois documentos do app (coleções com id + config). */
export function mesclar<T extends Obj>(base: Obj, local: T, remoto: Obj): T {
  const out: Obj = { ...remoto }
  for (const k of new Set([...Object.keys(local), ...Object.keys(remoto)])) {
    const l = local[k], r = remoto[k], b = base[k]
    if (Array.isArray(l) || Array.isArray(r)) out[k] = mesclarLista((b as Reg[]) ?? [], (l as Reg[]) ?? [], (r as Reg[]) ?? [])
    else if (l && typeof l === 'object') out[k] = mesclarObjeto(b as Obj, l as Obj, (r as Obj) ?? {})
    else if (!igual(l, b)) out[k] = l
  }
  return out as T
}
