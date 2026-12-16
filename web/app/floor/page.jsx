import StaffSession from '../../components/StaffSession'
import FloorBoard from '../../components/floor/FloorBoard'

export const metadata = {
  title: 'Floor View | TableTap'
}

export default function FloorPage() {
  return (
    <StaffSession roles={['server', 'manager']}>
      <FloorBoard />
    </StaffSession>
  )
}
