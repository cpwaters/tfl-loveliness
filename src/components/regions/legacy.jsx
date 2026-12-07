import { Navigate, useParams } from 'react-router'
import Loader from '../loader'
import { servicePath, tflPath } from '../../js/regions'

// Old addresses, from before the site was organised by place.

// /tube/victoria/940GZZLUVIC is now under Greater London's TfL section.
export const LegacyTfl = ({ modes, loading }) => {
  const { legacy, '*': rest } = useParams()
  if (modes.some((m) => m.modeName === legacy)) return <Navigate to={tflPath(legacy, ...(rest ?? '').split('/'))} replace />
  if (loading) return <Loader label="Loading" />
  return <p className="notice">Page not found.</p>
}

// /national/service/123 is now /service/123.
export const LegacyService = () => <Navigate to={servicePath(useParams().routeId)} replace />
