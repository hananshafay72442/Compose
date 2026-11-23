import { RouterProvider } from 'react-router/dom';
import ThemeToggle from '../components/ThemeToggle.jsx';
import { router } from './router.jsx';

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <ThemeToggle />
    </>
  );
}
