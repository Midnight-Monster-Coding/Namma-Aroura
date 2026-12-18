import { RouterProvider } from 'react-router-dom'
import { StaffProvider } from './AuthContext'
import { router } from './router'

export function App() {
  return (
    <StaffProvider>
      <RouterProvider router={router} />
    </StaffProvider>
  )
}
