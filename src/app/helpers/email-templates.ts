import config from '../config';

export type EmailContent = { html: string; text: string };

const escapeHtml = (value: string | number) =>
  String(value).replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });

const brand = 'Earningshopltd';
const logoUrl = new URL('/assets/images/logo.png', config.frontendUrl).toString();

function layout({
  preheader,
  title,
  intro,
  content,
}: {
  preheader: string;
  title: string;
  intro: string;
  content: string;
}) {
  return [
    '<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>',
    escapeHtml(title),
    '</title></head><body style="margin:0;padding:24px 12px;background:#f3f7f4;color:#132b2a;font-family:Arial,\'Noto Sans Bengali\',sans-serif;">',
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">',
    escapeHtml(preheader),
    '</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;border-collapse:separate;border-spacing:0;background:#ffffff;border:1px solid #dce8e4;border-radius:18px;overflow:hidden;">',
    '<tr><td style="padding:22px 28px;background:#eaf8f3;border-bottom:1px solid #d5eee5;"><img src="',
    escapeHtml(logoUrl),
    '" alt="',
    brand,
    '" width="176" style="display:block;width:176px;max-width:100%;height:auto;border:0;"></td></tr>',
    '<tr><td style="padding:30px 28px 10px;"><p style="margin:0 0 10px;color:#08785f;font-size:13px;font-weight:700;letter-spacing:.04em;">',
    brand,
    '</p><h1 style="margin:0;color:#102b29;font-size:25px;line-height:1.35;">',
    escapeHtml(title),
    '</h1><p style="margin:14px 0 0;color:#526d6b;font-size:16px;line-height:1.8;">',
    escapeHtml(intro),
    '</p></td></tr><tr><td style="padding:20px 28px 30px;">',
    content,
    '</td></tr><tr><td style="padding:18px 28px;background:#f7faf8;border-top:1px solid #e2ece8;color:#71817f;font-size:12px;line-height:1.7;">এই ইমেইলটি স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে। কোনো সহায়তা লাগলে আমাদের সাপোর্ট টিমের সঙ্গে যোগাযোগ করুন।</td></tr></table></body></html>',
  ].join('');
}

function primaryButton(label: string, href: string) {
  return '<table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px;"><tr><td style="border-radius:10px;background:#08785f;"><a target="_blank" rel="noopener noreferrer" href="' +
    escapeHtml(href) +
    '" style="display:inline-block;padding:13px 22px;border-radius:10px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">' +
    escapeHtml(label) +
    '</a></td></tr></table>';
}

export function passwordResetEmail(otp: string): EmailContent {
  const html = layout({
    preheader: 'পাসওয়ার্ড পরিবর্তনের জন্য আপনার OTP',
    title: 'পাসওয়ার্ড রিসেট কোড',
    intro: 'আপনার অ্যাকাউন্টের পাসওয়ার্ড পরিবর্তনের অনুরোধ পাওয়া গেছে। নিচের কোডটি ব্যবহার করুন।',
    content:
      '<div style="padding:22px;border:1px solid #dce8e4;border-radius:14px;background:#f7faf8;text-align:center;"><p style="margin:0 0 10px;color:#526d6b;font-size:14px;">আপনার OTP</p><p style="margin:0;color:#08785f;font-size:34px;font-weight:700;letter-spacing:8px;">' +
      escapeHtml(otp) +
      '</p><p style="margin:14px 0 0;color:#71817f;font-size:13px;">কোডটি ১ ঘণ্টা পর্যন্ত কার্যকর থাকবে।</p></div><p style="margin:20px 0 0;color:#526d6b;font-size:14px;line-height:1.7;">আপনি এই অনুরোধ না করলে ইমেইলটি উপেক্ষা করুন। আপনার OTP কারও সঙ্গে শেয়ার করবেন না।</p>',
  });
  return {
    html,
    text: 'আপনার পাসওয়ার্ড রিসেট OTP: ' + otp + '\nকোডটি ১ ঘণ্টা পর্যন্ত কার্যকর থাকবে। আপনি এই অনুরোধ না করলে ইমেইলটি উপেক্ষা করুন।',
  };
}

export function adminCredentialsEmail({
  fullName,
  email,
  password,
  loginUrl,
}: {
  fullName: string;
  email: string;
  password: string;
  loginUrl: string;
}): EmailContent {
  const html = layout({
    preheader: 'আপনার Earningshopltd admin অ্যাকাউন্ট তৈরি হয়েছে',
    title: 'আপনার admin অ্যাকাউন্ট প্রস্তুত',
    intro: fullName + ', আপনাকে Earningshopltd admin হিসেবে যুক্ত করা হয়েছে। নিচের তথ্য দিয়ে admin dashboard-এ লগইন করুন।',
    content:
      '<div style="padding:18px 20px;border:1px solid #dce8e4;border-radius:14px;background:#f7faf8;"><p style="margin:0 0 7px;color:#71817f;font-size:13px;">লগইন ইমেইল</p><p style="margin:0 0 18px;color:#132b2a;font-size:16px;font-weight:700;overflow-wrap:anywhere;">' +
      escapeHtml(email) +
      '</p><p style="margin:0 0 7px;color:#71817f;font-size:13px;">অস্থায়ী পাসওয়ার্ড</p><p style="margin:0;padding:12px 14px;border-radius:9px;background:#eaf8f3;color:#075c4c;font-family:monospace;font-size:18px;font-weight:700;overflow-wrap:anywhere;">' +
      escapeHtml(password) +
      '</p></div>' +
      primaryButton('Admin dashboard-এ লগইন করুন', loginUrl) +
      '<div style="margin-top:22px;padding:14px 16px;border-left:3px solid #e9ad36;border-radius:8px;background:#fff9e9;color:#775318;font-size:13px;line-height:1.7;">নিরাপত্তার জন্য প্রথম লগইনের পর Settings থেকে পাসওয়ার্ড পরিবর্তন করুন। এই অস্থায়ী পাসওয়ার্ড অন্য কারও সঙ্গে শেয়ার করবেন না।</div>',
  });
  return {
    html,
    text:
      'আপনার Earningshopltd admin অ্যাকাউন্ট তৈরি হয়েছে.\nইমেইল: ' +
      email +
      '\nঅস্থায়ী পাসওয়ার্ড: ' +
      password +
      '\nলগইন: ' +
      loginUrl +
      '\nনিরাপত্তার জন্য লগইনের পর পাসওয়ার্ড পরিবর্তন করুন।',
  };
}

export function orderConfirmedEmail({
  orderId,
  expectedDelivery,
}: {
  orderId: string;
  expectedDelivery?: string;
}): EmailContent {
  const deliveryLine = expectedDelivery
    ? '<p style="margin:18px 0 0;color:#526d6b;font-size:14px;line-height:1.7;">সম্ভাব্য ডেলিভারি: <strong>' +
      escapeHtml(expectedDelivery) +
      '</strong></p>'
    : '';
  const html = layout({
    preheader: 'আপনার অর্ডার ' + orderId + ' নিশ্চিত হয়েছে',
    title: 'আপনার অর্ডার নিশ্চিত হয়েছে',
    intro: 'অর্ডার নম্বর ' + orderId + ' আমরা নিশ্চিত করেছি।',
    content:
      '<div style="padding:18px 20px;border:1px solid #bde9d7;border-radius:14px;background:#effbf5;"><p style="margin:0;color:#08785f;font-size:16px;font-weight:700;">অর্ডারটি প্রক্রিয়াকরণের জন্য প্রস্তুত।</p>' +
      deliveryLine +
      '</div><p style="margin:20px 0 0;color:#526d6b;font-size:14px;line-height:1.7;">অর্ডারের অবস্থা দেখতে আপনার অ্যাকাউন্টে লগইন করুন।</p>',
  });
  return {
    html,
    text:
      'আপনার অর্ডার ' +
      orderId +
      ' নিশ্চিত হয়েছে.' +
      (expectedDelivery ? ' সম্ভাব্য ডেলিভারি: ' + expectedDelivery + '.' : ''),
  };
}