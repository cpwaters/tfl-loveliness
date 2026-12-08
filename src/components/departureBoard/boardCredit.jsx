// Each feed's required credit, shown with its boards. National Rail asks for it right by the
// board (as text on a dot-matrix display); TfL's licence asks for the words "Powered by TfL
// Open Data"; the bus data is under the Open Government Licence.
const CREDITS = {
  rail: (
    <>
      Powered by{' '}
      <a href="https://www.nationalrail.co.uk/" target="_blank" rel="noreferrer">
        National Rail Enquiries
      </a>
    </>
  ),
  tfl: (
    <>
      Powered by{' '}
      <a href="https://tfl.gov.uk/info-for/open-data-users/" target="_blank" rel="noreferrer">
        TfL Open Data
      </a>
    </>
  ),
  bus: (
    <>
      Contains public sector information from the{' '}
      <a href="https://data.bus-data.dft.gov.uk/" target="_blank" rel="noreferrer">
        Bus Open Data Service
      </a>
      , licensed under the{' '}
      <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer">
        Open Government Licence v3.0
      </a>
    </>
  ),
}

const BoardCredit = ({ kind }) => CREDITS[kind] ?? null

export default BoardCredit
