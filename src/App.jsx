import { Routes, Route } from 'react-router-dom'
import { StoreLayout, Home, Shop, About, ProductDetails, Cart, Checkout, OrderPage } from './pages/Store'
import { Shipping, Returns, Privacy, Terms, Contact } from './pages/Policies'
import { AdminLayout, Dashboard, Products, ProductForm, Inventory, Orders, Settings } from './pages/Admin'
import { Empty } from './components/ui'
export default function App() {
  return <Routes>
    <Route element={<StoreLayout />}>
      <Route index element={<Home />} /><Route path="shop" element={<Shop />} /><Route path="about" element={<About />} />
      <Route path="product/:id" element={<ProductDetails />} /><Route path="cart" element={<Cart />} />
      <Route path="checkout" element={<Checkout />} /><Route path="order/:token" element={<OrderPage />} />
      <Route path="shipping" element={<Shipping />} /><Route path="returns" element={<Returns />} /><Route path="privacy" element={<Privacy />} />
      <Route path="terms" element={<Terms />} /><Route path="contact" element={<Contact />} />
      <Route path="*" element={<Empty title="Page not found." to="/" action="Go home" />} />
    </Route>
    <Route path="admin" element={<AdminLayout />}>
      <Route index element={<Dashboard />} /><Route path="products" element={<Products />} /><Route path="products/new" element={<ProductForm />} />
      <Route path="inventory" element={<Inventory />} /><Route path="orders" element={<Orders />} />
      <Route path="settings" element={<Settings />} />
    </Route>
  </Routes>
}
