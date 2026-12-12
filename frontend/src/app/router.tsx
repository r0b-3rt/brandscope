import { createBrowserRouter } from 'react-router-dom'
import HomePage from '../pages/home/HomePage'
import ComingSoonPage from '../pages/ComingSoonPage'

export const router = createBrowserRouter([
  { path: '/', element: <HomePage /> },
  { path: '/login', element: <ComingSoonPage /> },
  { path: '/signup', element: <ComingSoonPage /> },
  { path: '*', element: <ComingSoonPage notFound /> },
])
