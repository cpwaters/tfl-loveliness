const RouteSections = ({ sections = [] }) => (
  <>
    <p>Route Sections</p>
    <ul>
      {sections.map((sec) => (
        <li key={`${sec.originator}-${sec.destination}`}>{sec.originationName} → {sec.destinationName}</li>
      ))}
    </ul>
  </>
)

export default RouteSections
