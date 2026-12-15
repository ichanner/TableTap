import './globals.css'

export const metadata = {
  title: 'TableTap',
  description: 'Order from your table'
}

export default function RootLayout({children}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
