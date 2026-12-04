interface Props { page: number; pages: number; onPage: (p: number) => void; texte: string }

function pagesVisibles(page: number, total: number): Array<number | '…'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  if (page <= 4) return [1, 2, 3, 4, 5, '…', total]
  if (page >= total - 3) return [1, '…', total - 4, total - 3, total - 2, total - 1, total]
  return [1, '…', page - 1, page, page + 1, '…', total]
}

export default function Pager({ page, pages, onPage, texte }: Props) {
  const items = pagesVisibles(page, pages)
  return (
    <div className="pager">
      <small>{texte}</small>
      <div className="pager-btns">
        <button disabled={page === 1} onClick={() => onPage(page - 1)}>Précédent</button>
        {items.map((p, i) =>
          p === '…'
            ? <span key={`dots-${i}`} className="pager-dots" aria-hidden="true">…</span>
            : <button key={p} className={page === p ? 'on' : ''} onClick={() => onPage(p)}>{p}</button>,
        )}
        <button disabled={page === pages} onClick={() => onPage(page + 1)}>Suivant</button>
      </div>
    </div>
  )
}
