import LineIdentifier from './lineIdentifier'

const LineGroup = ({ lg, mode }) => (
  <>
    <div>
      <p>{lg.naptanIdReference}</p>
      <p>{lg.stationAtcoCode}</p>
    </div>
    {lg.lineIdentifier?.map((li) => <LineIdentifier key={li} li={li} mode={mode} />)}
  </>
)

export default LineGroup
