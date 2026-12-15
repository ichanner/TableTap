const apiUrl = (process.env.INTERNAL_API_URL || 'http://localhost:4000').replace(/\/$/, '')

export default {
  async rewrites() {
    return [
      {source: '/api/:path*', destination: `${apiUrl}/api/:path*`},
      {source: '/uploads/:path*', destination: `${apiUrl}/uploads/:path*`}
    ]
  }
}
