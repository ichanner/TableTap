export function staffHome(role) {
  return {manager: '/admin/menu', kitchen: '/kitchen', server: '/floor'}[role] || '/login'
}
