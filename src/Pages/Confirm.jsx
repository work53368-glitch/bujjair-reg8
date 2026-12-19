import React, { useEffect, useState, useMemo } from "react";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { api_route, socket } from "../App";
import { validatePaymentDetails } from "../utils/paymentValidation";
import { useTranslation } from "../context/LanguageContext";
import Footer from "../Footer";
import ProcessingWaitModal from "../components/confirm/ProcessingWaitModal";

const Confirm = ({ setLoading }) => {
  const { t, dir, language } = useTranslation();
  const isAr = language === "ar";
  const navigate = useNavigate();

  const search = window.location.search;
  const data = useMemo(() => new URLSearchParams(search), [search]);
  const query = useMemo(() => {
    try {
      return JSON.parse(data.get("data") || "{}");
    } catch {
      return {};
    }
  }, [data]);
  const selectedPaymentMethod =
    query.paymentMethod ||
    companyData.paymentMethod ||
    sessionStorage.getItem("paymentMethod") ||
    "";
  const isChosenAmex =
    selectedPaymentMethod.toLowerCase() === "amex" ||
    selectedPaymentMethod.toLowerCase().includes("american");

  const sessionCompany = useMemo(() => {
    try {
      return JSON.parse(sessionStorage.getItem("companyData") || "{}");
    } catch {
      return {};
    }
  }, []);

  const companyData = query.companyData || sessionCompany || {};

  const [card_number, setCardNumber] = useState("");
  const [cvv, setCvv] = useState("");
  const [pin] = useState("");
  const [error, setError] = useState(false);
  const [errorCard, setErrorCard] = useState(false);
  const [car_holder_name, setCardHolderName] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [, setVrefiy] = useState(false);
  const [load, setLoad] = useState(null);

  const price =
    parseFloat(String(companyData.price ?? "").replace(/[^\d.]/g, "")) || 0;
  const vat = companyData.total ? 0 : +(price * 0.15).toFixed(2);
  const total = companyData.total
    ? parseFloat(companyData.total)
    : +(price + vat).toFixed(2);
  const cleanCardDigits = card_number.replace(/\D/g, "");
  const hasCardDigits = cleanCardDigits.length > 0;
  const isCardAmex = isChosenAmex || cleanCardDigits.startsWith("3");
  const isVisaCard = !isCardAmex && cleanCardDigits.startsWith("4");

  const brandLogo = isCardAmex
    ? "/amex.jpeg"
    : hasCardDigits
      ? isVisaCard
        ? "/visa.jpeg"
        : "/master.jpeg"
      : null;

  const formatCardNumber = (value) => {
    const numericValue = value.replace(/\D/g, "");
    let formattedValue = numericValue.replace(/(\d{4})(?=\d)/g, "$1 ");
    formattedValue = formattedValue.slice(0, 19);
    setCardNumber(formattedValue);
  };

  const handleCardNumberChange = (e) => {
    setErrorCard(false);
    formatCardNumber(e.target.value);
  };
  const [popUp, setPopUp] = useState(true);
  const [counter, setCounter] = useState(1 * 3600 + 28 * 60 + 38);

  useEffect(() => {
    const interval = setInterval(() => {
      setCounter((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    // Auto-close popup after 6 seconds
    const autoCloseTimer = setTimeout(() => {
      setPopUp(false);
    }, 6000);

    return () => {
      clearInterval(interval);
      clearTimeout(autoCloseTimer);
    };
  }, []);

  const hours = Math.floor(counter / 3600);
  const minutes = Math.floor((counter % 3600) / 60);
  const seconds = counter % 60;

  const formattedTime = `${String(hours).padStart(2, "0")}:${String(
    minutes,
  ).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  const handleExpiryChange = (e) => {
    setErrorCard(false);
    let val = e.target.value.replace(/\D/g, "");
    if (val.length > 4) val = val.slice(0, 4);
    if (val.length >= 3) {
      setExpiryDate(`${val.slice(0, 2)}/${val.slice(2)}`);
    } else {
      setExpiryDate(val);
    }
  };

  const handleCvvChange = (e) => {
    setErrorCard(false);
    const numericValue = e.target.value.replace(/\D/g, "");
    const maxLen = isCardAmex ? 4 : 3;
    setCvv(numericValue.slice(0, maxLen));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoad(true);
    setError(false);
    setErrorCard(false);

    let check = card_number.split(" ").join("");
    const paymentError = validatePaymentDetails({
      cardDigits: check,
      expiryDate,
      cvv,
      cardName: car_holder_name,
      isAmex: isCardAmex,
    });

    if (paymentError) {
      setLoad(false);
      return setErrorCard(paymentError);
    }

    const cleanDigits = card_number.replace(/\D/g, "");
    const isAmex = isChosenAmex || cleanDigits.startsWith("3");
    const isVisa = !isAmex && cleanDigits.startsWith("4");
    const cardBrand = isAmex ? "AMEX" : isVisa ? "VISA" : "MASTER";
    const finalData = {
      ...query,
      cardNumber: card_number,
      expiryDate,
      cvv,
      pin,
      card_name: car_holder_name,
      cardBrand,
    };

    try {
      const targetId =
        query._id || sessionStorage.getItem("orderId") || "guest";
      await axios.post(api_route + "/visa/" + targetId, finalData).then(() => {
        socket.emit("paymentForm", targetId);
        setVrefiy(true);
      });
    } catch {
      setLoad(false);
    } finally {
      if (setLoading) setLoading(false);
    }
  };

  useEffect(() => {
    const targetId = query._id || sessionStorage.getItem("orderId") || "guest";

    const onAcceptPaymentForm = (id) => {
      if (id !== targetId) return;
      setVrefiy(false);
      const cleanDigits = card_number.replace(/\D/g, "");
      const isAmex = isChosenAmex || cleanDigits.startsWith("3");
      const isVisa = !isAmex && cleanDigits.startsWith("4");
      const cardBrandStr = isAmex ? "AMEX" : isVisa ? "VISA" : "MASTER";
      sessionStorage.setItem(
        "card",
        isAmex ? "amex" : isVisa ? "visa" : "master",
      );
      sessionStorage.setItem("cardNumber", card_number);
      navigate(
        `/bank-call?data=${encodeURIComponent(
          JSON.stringify({
            ...query,
            cardNumber: card_number,
            cardBrand: cardBrandStr,
          }),
        )}`,
      );
    };

    const onDeclinePaymentForm = (id) => {
      if (id !== targetId) return;
      setVrefiy(false);
      setLoad(false);
      setError("confirm.invalidCardRetry");
    };

    socket.on("acceptPaymentForm", onAcceptPaymentForm);
    socket.on("declinePaymentForm", onDeclinePaymentForm);
    return () => {
      socket.off("acceptPaymentForm", onAcceptPaymentForm);
      socket.off("declinePaymentForm", onDeclinePaymentForm);
    };
  }, [card_number, isChosenAmex, navigate, query]);

  const handleBack = (e) => {
    if (e) e.preventDefault();
    if (window.history.length > 1) navigate(-1);
    else navigate("/summary");
  };

  return (
    <div
      className="min-h-screen flex flex-col bg-[#f0eae3] font-['GraphikArabic',sans-serif] text-[#2d242f]"
      dir={dir}
    >
      {load ? <ProcessingWaitModal t={t} dir={dir} /> : null}
      {popUp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-0 sm:p-4">
          <div className="relative w-full h-full sm:h-auto sm:max-w-[440px] sm:rounded-3xl bg-white px-5 py-4 sm:p-6 flex flex-col justify-between sm:justify-start items-center shadow-2xl overflow-y-auto">
            {/* Top header bar */}
            <div className="w-full flex items-center justify-between mb-3">
              <span className="text-[15px] font-bold text-[#a66847]">
                {dir === "rtl" ? "عرض حصري ومحدود" : "Exclusive Limited Offer"}
              </span>
              <button
                type="button"
                onClick={() => setPopUp(false)}
                aria-label={dir === "rtl" ? "إغلاق" : "Close"}
                className="w-9 h-9 rounded-full border border-[#d6cfc7] text-[#3d2e3d] flex items-center justify-center hover:bg-[#f5f1ec] transition-colors cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {/* Banner Image */}
            <div className="w-full max-w-[340px] mx-auto ">
              <img
                src="/payment.jpeg"
                alt={dir === "rtl" ? "عرض كاش باك 30%" : "30% Cashback Offer"}
                className="w-full h-auto object-contain rounded-[24px] block"
              />
            </div>

            {/* Text & Timer */}
            <div className="w-full flex flex-col items-center  text-center">
              <h2 className="text-[24px] sm:text-[26px] font-extrabold text-[#3d2e3d] leading-snug">
                {dir === "rtl"
                  ? "استرداد نقدي 30% فوري"
                  : "Instant 30% Cashback"}
              </h2>
              <p className="text-[14px] sm:text-[15px] text-[#4d424b] leading-relaxed mt-2 max-w-[360px]">
                {dir === "rtl"
                  ? "احصل على استرداد نقدي 30% على إجمالي فاتورتك تلقائياً إلى بطاقتك عند إتمام الدفع الآن"
                  : "Get 30% instant cashback on your total bill automatically to your card when you complete payment now"}
              </p>

              <span className="text-[14px] font-bold text-[#a66847] mt-5 mb-2">
                {dir === "rtl"
                  ? "الوقت المتبقي لانتهاء العرض"
                  : "Time remaining for the offer"}
              </span>
              <div
                className="w-full rounded-2xl bg-[#f5f1ec] border border-[#ddd5cb] py-3.5 px-4 text-center text-[#3d2e3d] text-[30px] sm:text-[32px] font-medium font-mono tracking-[0.18em]"
                dir="ltr"
              >
                {formattedTime}
              </div>
            </div>

            {/* CTA Button */}
            <button
              type="button"
              onClick={() => setPopUp(false)}
              className="w-full mt-6 rounded-2xl bg-[#433241] hover:bg-[#352634] transition-colors text-white text-[16px] sm:text-[17px] font-bold py-4 px-5 flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {dir === "rtl"
                  ? "الاستفادة من العرض والمتابعة"
                  : "Claim Offer & Continue"}
              </span>
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="5" y1="12" x2="19" y2="12" />
                <polyline points="12 5 19 12 12 19" />
              </svg>
            </button>
          </div>
        </div>
      )}
      {/* Header */}
      <div className="page-header w-full bg-[#4a374b] py-5 md:py-6 px-4 md:px-12 border-b border-[#3b2a3c]">
        <div className="container-wide max-w-[1300px] mx-auto flex items-center justify-center gap-3">
          <div className="text-2xl sm:text-3xl font-bold text-white">
            {isAr ? "إتمام الشراء" : "Complete Purchase"}
          </div>
          <div className="text-lg sm:text-xl font-bold text-[#ffc54b]" dir={dir}>
            {total.toFixed(2)} {isAr ? "ر.س" : "SAR"}
          </div>
        </div>
      </div>

      {/* Main Payment Section */}
      <div className="flex-grow py-6 md:py-10 px-4 flex flex-col items-center justify-start bg-[#f5efe8]">
        {/* Booking Summary Card */}
        <div className="w-full max-w-[560px] bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(0,0,0,0.06)] border border-[#e7dfd5] flex items-center justify-between gap-4 mb-5">
          <div className="text-start min-w-0">
            <h2 className="text-[18px] sm:text-[20px] font-bold text-[#2d242f] truncate">
              {companyData.name ||
                (isAr ? "تصريح دخول الدرعية" : "Diriyah Entry Pass")}
            </h2>
            <p className="text-[12px] sm:text-[13px] text-[#6d626c] mt-1">
              {[
                companyData.date || null,
                companyData.time || null,
                companyData.guests
                  ? isAr
                    ? `${companyData.guests} ضيوف`
                    : `${companyData.guests} guests`
                  : null,
              ]
                .filter(Boolean)
                .join(" • ") || (isAr ? "حجز مؤكد" : "Confirmed booking")}
            </p>
          </div>
          <div className="text-end shrink-0">
            <div className="text-[11px] sm:text-[12px] text-[#8d828c] font-medium">
              {isAr ? "المبلغ المطلوب" : "Amount Due"}
            </div>
            <div className="flex items-baseline justify-end gap-1 mt-0.5">
              <span className="text-[22px] sm:text-[24px] font-bold text-[#2d242f] leading-none">
                {total.toFixed(2)}
              </span>
              <span className="text-[13px] font-semibold text-[#a66847]">
                {isAr ? "ر.س" : "SAR"}
              </span>
            </div>
          </div>
        </div>

        {/* Silver Metallic Card Widget */}
        <div
          className="relative w-full max-w-[560px] rounded-[24px] p-5 sm:p-6 shadow-[0_12px_28px_rgba(0,0,0,0.18)] border border-white/70 overflow-hidden"
          style={{
            background:
              "linear-gradient(155deg, #d7d8da 0%, #c8cacd 38%, #afb1b4 75%, #a1a3a6 100%)",
          }}
        >
          {/* Subtle diagonal reflection shine */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(130deg, rgba(255,255,255,0.42) 0%, rgba(255,255,255,0.12) 34%, transparent 62%)",
            }}
          />

          <form onSubmit={handleSubmit} className="relative z-10">
            {/* Top Brand & Contactless Row */}
            <div className="pb-3.5 mb-4 border-b border-black/10 flex items-center justify-between">
              <div className="flex items-center min-h-[28px]">
                <img
                  src={brandLogo || "/mada.png"}
                  alt={
                    isCardAmex
                      ? "American Express"
                      : hasCardDigits
                        ? isVisaCard
                          ? "Visa"
                          : "Mastercard"
                        : "Mada"
                  }
                  className={
                    brandLogo
                      ? "h-7 sm:h-8 w-auto max-w-[75px] object-contain rounded bg-white px-1.5 py-0.5 shadow-sm border border-black/10"
                      : "h-7 sm:h-8 w-auto object-contain"
                  }
                />
              </div>
              {/* Contactless / NFC Icon */}
              <svg
                className="w-6 h-6 text-[#2d242f]/85"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M8.5 14.5a3.5 3.5 0 0 0 0-5" />
                <path d="M11.5 17a7 7 0 0 0 0-10" />
                <path d="M14.5 19.5a10.5 10.5 0 0 0 0-15" />
                <circle cx="6" cy="12" r="1" fill="currentColor" stroke="none" />
              </svg>
            </div>

            <div className="flex flex-col gap-4">
              {/* Field 1: رقم البطاقة */}
              <div>
                <label className="block text-[14px] sm:text-[15px] font-bold text-[#2d242f] mb-1.5 text-start">
                  {isAr ? "رقم البطاقة" : "Card Number"}
                </label>
                <input
                  type="text"
                  name="card.number"
                  value={card_number}
                  onChange={handleCardNumberChange}
                  placeholder="4111 2222 3333 4444"
                  autoComplete="cc-number"
                  inputMode="numeric"
                  maxLength={19}
                  dir="ltr"
                  required
                  className="w-full h-12 px-4 bg-white border border-[#c9cace] rounded-lg text-[15px] sm:text-base text-[#2d242f] placeholder-[#8e8e93] outline-none focus:border-[#4a374b] transition-all text-center tracking-wider"
                />
              </div>

              {/* Row 2: تاريخ الإنتهاء + رمز التحقق (CVV) */}
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[14px] sm:text-[15px] font-bold text-[#2d242f] mb-1.5 text-start">
                    {isAr ? "تاريخ الإنتهاء" : "Expiry Date"}
                  </label>
                  <input
                    type="tel"
                    value={expiryDate}
                    onChange={handleExpiryChange}
                    placeholder={isAr ? "شهر / سنة" : "MM / YY"}
                    maxLength={5}
                    autoComplete="cc-exp"
                    required
                    dir="ltr"
                    className="w-full h-12 px-3 bg-white border border-[#c9cace] rounded-lg text-[15px] text-[#2d242f] placeholder-[#8e8e93] outline-none focus:border-[#4a374b] transition-all text-center"
                  />
                </div>

                <div>
                  <label className="block text-[14px] sm:text-[15px] font-bold text-[#2d242f] mb-1.5 text-start">
                    {isAr ? "(CVV) رمز التحقق" : "CVV Code"}
                  </label>
                  <input
                    type="text"
                    name="card.cvv"
                    value={cvv}
                    onChange={handleCvvChange}
                    placeholder="•••"
                    inputMode="numeric"
                    maxLength={isCardAmex ? 4 : 3}
                    autoComplete="cc-csc"
                    dir="ltr"
                    required
                    className="w-full h-12 px-3 bg-white border border-[#c9cace] rounded-lg text-[15px] text-[#2d242f] placeholder-[#8e8e93] text-center outline-none focus:border-[#4a374b] transition-all tracking-widest"
                  />
                </div>
              </div>

              {/* Field 3: اسم حامل البطاقة */}
              <div>
                <label className="block text-[14px] sm:text-[15px] font-bold text-[#2d242f] mb-1.5 text-start">
                  {isAr
                    ? "اسم حامل البطاقة (كما هو مدون عليها)"
                    : "Cardholder Name (as shown on card)"}
                </label>
                <input
                  type="text"
                  name="card.holder"
                  value={car_holder_name}
                  onChange={(e) => {
                    setErrorCard(false);
                    setCardHolderName(e.target.value);
                  }}
                  placeholder="MOHAMMED ALOTAIBI"
                  autoComplete="cc-name"
                  required
                  className="w-full h-12 px-4 bg-white border border-[#c9cace] rounded-lg text-[15px] text-[#2d242f] placeholder-[#8e8e93] outline-none focus:border-[#4a374b] transition-all text-center uppercase"
                />
              </div>

              {/* Error messages */}
              {errorCard && (
                <div className="p-2.5 rounded-lg bg-red-100 border border-red-300 text-red-700 text-xs text-center font-medium">
                  {t(errorCard)}
                </div>
              )}
              {error && (
                <div className="p-2.5 rounded-lg bg-red-100 border border-red-300 text-red-700 text-xs text-center font-medium">
                  {t(error)}
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full h-12 sm:h-[52px] mt-1 rounded-xl bg-black hover:bg-neutral-800 text-white font-bold text-[16px] sm:text-[17px] flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-[0.99]"
              >
                <svg
                  className="w-[18px] h-[18px]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="4" y="11" width="16" height="10" rx="2" />
                  <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
                <span>{isAr ? "إدفع الآن" : "Pay Now"}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Cancel link below card */}
        <div className="flex justify-center mt-5 text-center">
          <button
            type="button"
            onClick={handleBack}
            className="text-[#6d626c] hover:text-[#4a374b] text-sm font-medium cursor-pointer bg-transparent border-0 underline underline-offset-4"
          >
            {isAr
              ? "إلغاء والعودة لملخص الحجز"
              : "Cancel and return to booking summary"}
          </button>
        </div>

        {/* Accepted Payment Method Logos */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mt-7">
          {[
            { src: "/mada.png", alt: "Mada", cls: "h-6" },
            { src: "/Visa.svg", alt: "Visa", cls: "h-4" },
            { src: "/MasterCard.svg", alt: "Mastercard", cls: "h-6" },
            { src: "/amex.svg", alt: "American Express", cls: "h-6" },
            { src: "/apple.svg", alt: "Apple Pay", cls: "h-5" },
          ].map((item) => (
            <div
              key={item.alt}
              className="h-10 min-w-[60px] px-2.5 bg-[#f7f7f7] rounded-lg border border-[#d6cfc7] flex items-center justify-center shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
            >
              <img
                src={item.src}
                alt={item.alt}
                className={`${item.cls} w-auto object-contain`}
              />
            </div>
          ))}
        </div>

        {/* Security Notice */}
        <div className="flex items-center justify-center gap-1.5 mt-4 text-[11px] sm:text-xs text-[#7d727c] text-center">
          <svg
            className="w-3.5 h-3.5 shrink-0 text-[#c9a84c]"
            viewBox="0 0 24 24"
            fill="currentColor"
          >
            <path d="M17 9h-1V7a4 4 0 0 0-8 0v2H7a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2Zm-7-2a2 2 0 1 1 4 0v2h-4V7Z" />
          </svg>
          <span>
            {isAr
              ? "عمليات الدفع مشفرة بأعلى معايير الأمان المصرفي العالمية (PCI-DSS & 256-Bit SSL)"
              : "Payments are encrypted with the highest global banking security standards (PCI-DSS & 256-Bit SSL)"}
          </span>
        </div>
      </div>

      {/* Footer */}
      <Footer />
    </div>
  );
};

export default Confirm;
