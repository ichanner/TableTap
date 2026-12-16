function createEvents(io) {
  const orderEvent = (event, order) => {
    let target = io.to(`restaurant:${order.restaurantId}`)
    if (order.sessionId) target = target.to(`session:${order.sessionId}`)
    target.emit(event, order)
  }

  const serviceEvent = (event, request) => {
    io.to(`restaurant:${request.restaurantId}`)
      .to(`table:${request.tableId}`).emit(event, request)
  }

  const menuEvent = (event, restaurantId, change) => {
    io.to(`restaurant:${restaurantId}`)
      .to(`menu:${restaurantId}`).emit(event, change)
  }

  return {
    orderNew: order => orderEvent('order:new', order),
    orderUpdated: order => orderEvent('order:updated', order),
    serviceRequest: request => serviceEvent('service:request', request),
    serviceAck: request => serviceEvent('service:ack', request),
    menuUpdated: (restaurantId, change) => menuEvent('menu:updated', restaurantId, change),
    menuSoldout: item => menuEvent('menu:soldout', item.restaurantId, item),
    tablesChanged: restaurantId => io.to(`restaurant:${restaurantId}`).emit('tables:changed'),
    tableClosed: (restaurantId, tableId, closedCount) => {
      io.to(`restaurant:${restaurantId}`).to(`table:${tableId}`)
        .emit('table:closed', {tableId, status: 'available', closedCount})
      io.in(`table:${tableId}`).disconnectSockets(true)
    }
  }
}

export default createEvents
