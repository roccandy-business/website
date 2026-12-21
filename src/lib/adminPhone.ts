export const phoneError =
  "Enter a valid phone number including the area or country code, or leave it blank.";
export function validAdminPhone(value: string) {
  const phone = value.trim();
  if (!phone) return true;
  if (!/^\+?[\d ().-]+$/.test(phone)) return false;
  const digits = phone.replace(/\D/g, "");
  if (/^(\d)\1+$/.test(digits)) return false;
  if (phone.startsWith("+"))
    return digits.startsWith("61")
      ? /^61[23478]\d{8}$/.test(digits)
      : /^[1-9]\d{7,14}$/.test(digits);
  return /^(?:0[23478]\d{8}|61[23478]\d{8}|13\d{4}|1[38]00\d{6}|[2-9]\d{7})$/.test(
    digits,
  );
}
