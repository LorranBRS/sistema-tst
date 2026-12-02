// Botão "Link do cliente" em Empresas: cria, copia ou desativa o link do portal (só leitura) daquela empresa.
import { useEffect, useState } from 'react'
import { ExternalLink, Link2, Trash2 } from 'lucide-react'
import { Modal, navegar, toast } from './ui'
import { usePlano } from '../lib/plano'
import { SeloPro } from './Pro'
import { apagarPortal, criarPortal, linkDoPortal, listarPortais, nuvemConfigurada, useNuvem, type Portal } from '../lib/nuvem'

export function BotaoLinkCliente({ empresaId, nome }: { empresaId: string; nome: string }) {
  const n = useNuvem()
  const [aberto, setAberto] = useState(false)
  const plano = usePlano()
  if (!nuvemConfigurada || !n.sessao) return null
  if (!plano.pro)
    return (
      <button className="btn btn-sm" onClick={() => confirm('O link do cliente é do plano Pro: o cliente acompanha as pendências da empresa sem precisar de login.\n\nVer o plano Pro?') && navegar('/app/plano')} title="Recurso do plano Pro">
        <Link2 size={14} /> Link do cliente <SeloPro />
      </button>
    )
  return (
    <>
      <button className="btn btn-sm" onClick={() => setAberto(true)} title="Link só de leitura para o cliente acompanhar as pendências">
        <Link2 size={14} /> Link do cliente
      </button>
      {aberto && <JanelaLink empresaId={empresaId} nome={nome} onClose={() => setAberto(false)} />}
    </>
  )
}

function JanelaLink({ empresaId, nome, onClose }: { empresaId: string; nome: string; onClose: () => void }) {
  const [portal, setPortal] = useState<Portal | null | undefined>(undefined)
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => { listarPortais().then((l) => setPortal(l.find((p) => p.empresa_id === empresaId) ?? null)).catch(() => setPortal(null)) }, [empresaId])
  const link = portal ? linkDoPortal(portal.token) : ''

  async function executar(f: () => Promise<void>) {
    setOcupado(true)
    try { await f() } catch (e) { alert((e as Error).message) } finally { setOcupado(false) }
  }

  return (
    <Modal titulo={`Link do cliente · ${nome}`} onClose={onClose}>
      <p style={{ marginTop: 0 }}>
        Um link <b>só de leitura</b> para o cliente acompanhar, sem precisar de conta: treinamentos e ASOs vencidos ou a vencer, plano de ação, extintores, equipamentos e últimas inspeções. Ele sempre mostra a situação atual.
      </p>
      {portal === undefined ? <p className="nota">Carregando...</p> : portal ? (
        <>
          <div className="link-caixa"><input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Link do cliente" /></div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
            <button className="btn btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado') } catch { prompt('Copie o link:', link) } }}><Link2 size={16} /> Copiar link</button>
            <a className="btn" href={link} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Abrir</a>
            <button className="btn btn-danger" disabled={ocupado} onClick={() => confirm('Desativar este link? Quem tiver o link não verá mais nada.') && executar(async () => { await apagarPortal(portal.token); setPortal(null); toast('Link desativado') })}><Trash2 size={16} /> Desativar</button>
          </div>
          <p className="nota">Não mostra documentos, telefones ou dados de saúde além do vencimento do ASO. Se o link vazar, desative e gere outro.</p>
        </>
      ) : (
        <button className="btn btn-primary" disabled={ocupado} onClick={() => executar(async () => { setPortal(await criarPortal(empresaId)); toast('Link criado') })}><Link2 size={16} /> Criar link</button>
      )}
    </Modal>
  )
}
