const MapEmbed = ({ lat, lon, title = 'Map' }) => (
  <div className="map">
    <iframe
      title={`${title} map`}
      loading="lazy"
      referrerPolicy="no-referrer-when-downgrade"
      src={`https://maps.google.com/maps?q=${lat},${lon}&output=embed`}
    />
  </div>
)

export default MapEmbed
