import { getCustomer } from "@/lib/auth";
import { CheckoutForm } from "@/components/store/checkout-form";
import { cachedStorefront } from "@/lib/store-data";

export const metadata = { title: "Checkout" };

export default async function CheckoutPage() {
  const [user, sf] = await Promise.all([getCustomer(), cachedStorefront()]);
  return (
    <CheckoutForm
      note={sf.text.checkoutNote}
      user={user ? { name: user.name, email: user.email, phone: user.phone, address: user.address, city: user.city, postalCode: user.postalCode } : null}
    />
  );
}
