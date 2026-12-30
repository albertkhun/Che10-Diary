import { Routes, Route } from 'react-router-dom'
import { StoreLayout, Home, Shop, About, ProductDetails, Cart, Checkout, OrderSuccess } from './pages/Store'
import { AdminLayout, Dashboard, Products, ProductForm, Inventory, Orders } from './pages/Admin'
import { Empty } from './components/ui'
export default function App() {
  return <Routes>
    <Route element={<StoreLayout />}>
      <Route index element={<Home />} /><Route path="shop" element={<Shop />} /><Route path="about" element={<About />} />
      <Route path="product/:id" element={<ProductDetails />} /><Route path="cart" element={<Cart />} />
      <Route path="checkout" element={<Checkout />} /><Route path="order-success" element={<OrderSuccess />} />
      <Route path="*" element={<Empty title="Page not found." to="/" action="Go home" />} />
    </Route>
    <Route path="admin" element={<AdminLayout />}>
      <Route index element={<Dashboard />} /><Route path="products" element={<Products />} /><Route path="products/new" element={<ProductForm />} />
      <Route path="inventory" element={<Inventory />} /><Route path="orders" element={<Orders />} />
    </Route>
  </Routes>
}
