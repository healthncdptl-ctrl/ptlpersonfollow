import Swal from 'sweetalert2';
import { parseSupabaseError } from './supabase';

const PRIMARY_GREEN = '#1B6B4A';
const MUTED_SLATE = '#64748B';

export function showSavingAlert(title = 'กำลังบันทึกข้อมูล...', text = 'ระบบกำลังส่งข้อมูลไปยังฐานข้อมูล Supabase') {
  Swal.fire({
    title,
    text,
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    didOpen: () => {
      Swal.showLoading();
    },
  });
}

export function showSaveSuccessAlert(title = 'บันทึกข้อมูลสำเร็จ', text = 'อัปเดตข้อมูลลงฐานข้อมูลเรียบร้อยแล้ว') {
  return Swal.fire({
    icon: 'success',
    title,
    text,
    confirmButtonText: 'ตกลง',
    confirmButtonColor: PRIMARY_GREEN,
    timer: 2200,
    timerProgressBar: true,
  });
}

export function showSaveErrorAlert(title = 'บันทึกข้อมูลไม่สำเร็จ', detail?: string) {
  return Swal.fire({
    icon: 'error',
    title,
    text: detail || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล กรุณาตรวจสอบสิทธิ์หรือข้อมูลที่กรอก',
    confirmButtonText: 'ปิด',
    confirmButtonColor: PRIMARY_GREEN,
  });
}

export async function confirmDeleteAlert(itemLabel: string): Promise<boolean> {
  const result = await Swal.fire({
    icon: 'warning',
    title: 'ยืนยันการลบข้อมูล',
    text: `คุณต้องการลบรายการ "${itemLabel}" ใช่หรือไม่? การดำเนินการนี้ไม่สามารถย้อนกลับได้`,
    showCancelButton: true,
    confirmButtonText: 'ยืนยันการลบ',
    cancelButtonText: 'ยกเลิก',
    confirmButtonColor: '#B91C1C',
    cancelButtonColor: MUTED_SLATE,
    reverseButtons: true,
  });
  return result.isConfirmed;
}

export async function executeWithSavingAlert<T>(
  operation: () => Promise<{ data?: T; error: unknown }>,
  messages: {
    loadingTitle?: string;
    successTitle?: string;
    successText?: string;
    errorTitle?: string;
  } = {}
): Promise<{ ok: boolean; data?: T; isPermissionDenied?: boolean }> {
  showSavingAlert(messages.loadingTitle || 'กำลังบันทึกข้อมูล...');
  try {
    const { data, error } = await operation();
    if (error) {
      const parsed = parseSupabaseError(error);
      await showSaveErrorAlert(
        messages.errorTitle || 'บันทึกข้อมูลไม่สำเร็จ',
        parsed.message
      );
      return { ok: false, isPermissionDenied: parsed.isPermissionDenied };
    }
    await showSaveSuccessAlert(
      messages.successTitle || 'บันทึกข้อมูลสำเร็จ',
      messages.successText || 'ข้อมูลถูกบันทึกลงในระบบเรียบร้อยแล้ว'
    );
    return { ok: true, data };
  } catch (err) {
    const parsed = parseSupabaseError(err);
    await showSaveErrorAlert(
      messages.errorTitle || 'บันทึกข้อมูลไม่สำเร็จ',
      parsed.message
    );
    return { ok: false, isPermissionDenied: parsed.isPermissionDenied };
  }
}
