import { Link } from 'react-router';

export default function RoomDataError({ error, retry }) {
  return <div role="alert" style={{ padding: 24 }}><p>{error.message}</p>
    {error.status === 401 ? <Link to={'/login?next=' + encodeURIComponent(window.location.pathname)}>Sign in</Link>
      : <button type="button" onClick={retry}>Try again</button>}
  </div>;
}
