interface Props { page: number; pages: number; onPage: (p: number) => void; texte: string }

export default function Pager({ page, pages, onPage, texte }: Props) {
  return (
    <div className="pager">
      <small>{texte}</small>
      <div>
        <button disabled={page === 1} onClick={() => onPage(page - 1)}>Précédent</button>
        {Array.from({ length: pages }, (_, i) => <button key={i} className={page === i + 1 ? 'on' : ''} onClick={() => onPage(i + 1)}>{i + 1}</button>)}
        <button disabled={page === pages} onClick={() => onPage(page + 1)}>Suivant</button>
      </div>
    </div>
  )
}
