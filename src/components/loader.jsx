const Loader = ({ label = 'Loading' }) => (
  <div className="loader" role="status">
    <span className="visually-hidden">{label}…</span>
  </div>
)

export default Loader
