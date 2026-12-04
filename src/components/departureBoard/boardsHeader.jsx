const BoardsHeader = ({ eyebrow = 'Live departures', title, subtitle }) => (
  <header className="page-head">
    <div>
      <p className="eyebrow">{eyebrow}</p>
      <h1 className="page-head__title">{title}</h1>
      {subtitle && <p className="muted">{subtitle}</p>}
    </div>
  </header>
)

export default BoardsHeader
