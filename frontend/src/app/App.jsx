import { RouterProvider } from 'react-router/dom';
import PrivacyNotice from '../features/privacy/PrivacyNotice';
import { router } from './router.jsx';

export default function App() {
  return <><RouterProvider router={router} /><PrivacyNotice /></>;
}
