import { NextResponse } from 'next/server';

const NOT_CONFIGURED_RESPONSE = {
  error: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'API backend chưa được cấu hình. Vui lòng thiết lập biến môi trường NEXT_PUBLIC_SUPABASE_URL.',
    request_id: 'fe-stub',
  },
};

export async function GET() {
  return NextResponse.json(NOT_CONFIGURED_RESPONSE, { status: 503 });
}

export async function POST() {
  return NextResponse.json(NOT_CONFIGURED_RESPONSE, { status: 503 });
}

export async function PATCH() {
  return NextResponse.json(NOT_CONFIGURED_RESPONSE, { status: 503 });
}

export async function DELETE() {
  return NextResponse.json(NOT_CONFIGURED_RESPONSE, { status: 503 });
}
