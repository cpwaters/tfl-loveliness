const OGL = 'https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/'

const External = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
)

// Every data source's credit, as its licence asks, and that the site is independent.
const Footer = () => (
  <footer className="site-footer">
    <h2 className="site-footer__title">Data and credits</h2>
    <ul className="site-footer__list">
      <li>
        Powered by <External href="https://tfl.gov.uk/info-for/open-data-users/">TfL Open Data</External>. Contains OS
        data © Crown copyright and database rights 2016 and Geomni UK Map data © and database rights 2019.
      </li>
      <li>
        Powered by <External href="https://www.nationalrail.co.uk/">National Rail Enquiries</External>. Contains
        information of Network Rail Infrastructure Limited licensed under its{' '}
        <External href="https://www.networkrail.co.uk/who-we-are/transparency-and-ethics/transparency/open-data-feeds/network-rail-infrastructure-limited-data-feeds-licence">
          data feeds licence
        </External>
        .
      </li>
      <li>
        Bus and tram timetables and live bus positions from the{' '}
        <External href="https://data.bus-data.dft.gov.uk/">Bus Open Data Service</External>; stops and areas from
        NaPTAN and the NPTG. Contains public sector information licensed under the{' '}
        <External href={OGL}>Open Government Licence v3.0</External>.
      </li>
      <li>
        Station list from <External href="https://github.com/davwheat/uk-railway-stations">uk-railway-stations</External>{' '}
        under the <External href="https://opendatacommons.org/licenses/odbl/1-0/">ODbL</External>. Map data ©{' '}
        <External href="https://www.openstreetmap.org/copyright">OpenStreetMap</External> contributors.
      </li>
    </ul>
    <p className="site-footer__note">
      Transport Loveliness is independent. It isn’t affiliated with or endorsed by Transport for London, National Rail,
      Network Rail or any transport operator; their names are used only to identify their services.
    </p>
  </footer>
)

export default Footer
