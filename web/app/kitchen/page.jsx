import StaffSession from '../../components/StaffSession'
import KitchenBoard from '../../components/kitchen/KitchenBoard'

export const metadata = {title: 'Kitchen | TableTap'}

export default function KitchenPage() {
  return (
    <StaffSession roles={['kitchen', 'manager']}>
      <KitchenBoard />
    </StaffSession>
  )
}
