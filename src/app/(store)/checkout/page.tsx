import { getCustomer } from "@/lib/auth";
import { CheckoutForm } from "@/components/store/checkout-form";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const user = await getCustomer();
  return (
    <CheckoutForm
      user={user ? { name: user.name, email: user.email, phone: user.phone, address: user.address, city: user.city, postalCode: user.postalCode } : null}
    />
  );
}
