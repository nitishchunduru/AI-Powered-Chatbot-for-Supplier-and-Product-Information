export default function ResultTable({ result }) {
  if (result.result_type === 'products' && result.products.length > 0) {
    return (
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Brand</th>
            <th>Price</th>
            <th>Stock</th>
            <th>Supplier</th>
          </tr>
        </thead>
        <tbody>
          {result.products.map((p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.brand}</td>
              <td>
                {Number(p.unit_price).toFixed(2)} {p.currency}
              </td>
              <td>{p.in_stock ? 'In stock' : 'Out of stock'}</td>
              <td>{p.supplier_name}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  if (result.result_type === 'suppliers' && result.suppliers.length > 0) {
    return (
      <table>
        <thead>
          <tr>
            <th>Supplier</th>
            <th>Category</th>
            <th>Country</th>
            <th>Rating</th>
            <th>Contact</th>
          </tr>
        </thead>
        <tbody>
          {result.suppliers.map((s) => (
            <tr key={s.id}>
              <td>{s.name}</td>
              <td>{s.category}</td>
              <td>{s.country}</td>
              <td>{s.rating}</td>
              <td>{s.email}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return null;
}
