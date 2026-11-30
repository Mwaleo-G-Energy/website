"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, Suspense } from "react";
import Confetti from "react-confetti";
import { WHATSAPP_URL } from "@/lib/contact";
import { orderIdFromReturn, orderPath } from "@/lib/orderReturn";

const linkClass = "underline decoration-brand-gold underline-offset-4 hover:text-brand-leaf-ink";

const SuccessPageContent = () => {
  const searchParams = useSearchParams();
  const router = useRouter();

  const orderId = orderIdFromReturn(searchParams.get("orderId"));

  useEffect(() => {
    if (!orderId) return;

    const timer = setTimeout(() => {
      router.push(orderPath(orderId));
    }, 5000);

    return () => {
      clearTimeout(timer);
    };
  }, [orderId, router]);

  // Opened without a real order: say so, and give the buyer a way to reach the shop.
  if (!orderId) {
    return (
      <div className="mx-auto flex min-h-[50vh] max-w-xl flex-col justify-center gap-4 px-4 py-10">
        <h1 className="font-display text-3xl font-bold text-gray-900">We could not find an order</h1>
        <p className="text-gray-700">
          This page only shows an order after checkout. If you paid and did not see a confirmation, message us and we will check.
        </p>
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/shop" className={linkClass}>
            Back to the shop
          </Link>
          {WHATSAPP_URL && (
            <a href={WHATSAPP_URL} className={linkClass}>
              Message us on WhatsApp
            </a>
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 items-center justify-center h-[calc(100vh-180px)]">
      <Confetti width={2000} height={1000} />
      <h1 className="text-6xl text-green-700">Order received</h1>
      <h3 className="">You are being taken to your order...</h3>
      <Link href={orderPath(orderId)} className={linkClass}>
        View your order now
      </Link>
    </div>
  );
};

const SuccessPage = () => {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <SuccessPageContent />
    </Suspense>
  )
}

export default SuccessPage;
