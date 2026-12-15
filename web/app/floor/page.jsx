import SocketProvider from '../../components/SocketProvider'
import FloorBoard from '../../components/floor/FloorBoard'

export const metadata = {
  title: 'Floor View | TableTap'
}

export default function FloorPage() {
  return (
    <SocketProvider type="staff">
      <FloorBoard />
    </SocketProvider>
  )
}
