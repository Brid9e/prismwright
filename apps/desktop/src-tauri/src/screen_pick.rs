//! 整屏截图：颜色面板里「从屏幕拾取」的原生后端。
//!
//! WebView2 没有可用的 Web `EyeDropper`（调用后无任何反应），所以吸管改走 GDI：
//! `GetDC(NULL)` 取整块虚拟桌面（含所有显示器）→ 兼容位图 `BitBlt` → `GetDIBits`
//! 拿到 BGRA 像素 → 转 RGBA → PNG → base64 回传前端。前端把图片铺成全屏覆盖层，
//! 点击位置直接对应截图里的源像素，颜色不会被覆盖层缩放影响。
//!
//! 只实现 Windows；其他平台让命令返回错误，前端展示「无法截取屏幕」。

use base64::Engine as _;

/// 一帧 RGBA 截图。
struct Shot {
    width: u32,
    height: u32,
    /// 每像素 4 字节，`width * height * 4`。
    pixels: Vec<u8>,
}

/// 截取整个虚拟桌面，返回 base64 编码的 PNG（不带 data URL 前缀）。
///
/// `async` + `spawn_blocking`：`BitBlt` 在 4K 多屏下可能耗时数十毫秒，放到阻塞线程池
/// 里避免占住异步运行时的主线程。
#[tauri::command]
pub async fn capture_screen_png() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(capture_png_base64)
        .await
        .map_err(|err| format!("screen capture task failed: {err}"))?
}

/// 截屏并编码为 base64 PNG。
fn capture_png_base64() -> Result<String, String> {
    let shot = capture_rgba()?;
    let png = encode_png(&shot)?;
    Ok(base64::engine::general_purpose::STANDARD.encode(png))
}

/// 把 RGBA 像素编码成 PNG。
fn encode_png(shot: &Shot) -> Result<Vec<u8>, String> {
    let mut out = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, shot.width, shot.height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        let mut writer = encoder
            .write_header()
            .map_err(|err| format!("png header failed: {err}"))?;
        writer
            .write_image_data(&shot.pixels)
            .map_err(|err| format!("png write failed: {err}"))?;
    }
    Ok(out)
}

#[cfg(windows)]
fn capture_rgba() -> Result<Shot, String> {
    use windows_sys::Win32::Graphics::Gdi::{
        BitBlt, CreateCompatibleBitmap, CreateCompatibleDC, DeleteDC, DeleteObject, GetDC,
        GetDIBits, ReleaseDC, SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, CAPTUREBLT,
        DIB_RGB_COLORS, SRCCOPY,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetSystemMetrics, SM_CXVIRTUALSCREEN, SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN,
        SM_YVIRTUALSCREEN,
    };

    // SAFETY：所有句柄都在本函数内创建并在返回前释放；缓冲区大小与位图尺寸严格一致，
    // `GetDIBits` 只写入 `width * height * 4` 字节。
    unsafe {
        let x = GetSystemMetrics(SM_XVIRTUALSCREEN);
        let y = GetSystemMetrics(SM_YVIRTUALSCREEN);
        let width = GetSystemMetrics(SM_CXVIRTUALSCREEN);
        let height = GetSystemMetrics(SM_CYVIRTUALSCREEN);
        if width <= 0 || height <= 0 {
            return Err("no display available".to_string());
        }

        let screen = GetDC(std::ptr::null_mut());
        if screen.is_null() {
            return Err("GetDC failed".to_string());
        }
        let mem = CreateCompatibleDC(screen);
        if mem.is_null() {
            ReleaseDC(std::ptr::null_mut(), screen);
            return Err("CreateCompatibleDC failed".to_string());
        }
        let bitmap = CreateCompatibleBitmap(screen, width, height);
        if bitmap.is_null() {
            DeleteDC(mem);
            ReleaseDC(std::ptr::null_mut(), screen);
            return Err("CreateCompatibleBitmap failed".to_string());
        }

        let previous = SelectObject(mem, bitmap);
        // CAPTUREBLT 让分层窗口（部分浮层 / 透明窗口）也进截图。
        let copied = BitBlt(mem, 0, 0, width, height, screen, x, y, SRCCOPY | CAPTUREBLT);

        let mut info: BITMAPINFO = std::mem::zeroed();
        info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as u32;
        info.bmiHeader.biWidth = width;
        // 负高度 = 自上而下存行，省掉后面翻转。
        info.bmiHeader.biHeight = -height;
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        info.bmiHeader.biCompression = BI_RGB;

        let mut pixels = vec![0u8; width as usize * height as usize * 4];
        let lines = if copied != 0 {
            GetDIBits(
                mem,
                bitmap,
                0,
                height as u32,
                pixels.as_mut_ptr() as *mut core::ffi::c_void,
                &mut info,
                DIB_RGB_COLORS,
            )
        } else {
            0
        };

        SelectObject(mem, previous);
        DeleteObject(bitmap);
        DeleteDC(mem);
        ReleaseDC(std::ptr::null_mut(), screen);

        if copied == 0 || lines == 0 {
            return Err("BitBlt/GetDIBits failed".to_string());
        }

        // GDI 给的是 BGRA，且 alpha 位通常为 0（不代表透明）；转 RGBA 并补满不透明。
        for px in pixels.chunks_exact_mut(4) {
            px.swap(0, 2);
            px[3] = 255;
        }

        Ok(Shot {
            width: width as u32,
            height: height as u32,
            pixels,
        })
    }
}

#[cfg(not(windows))]
fn capture_rgba() -> Result<Shot, String> {
    Err("screen capture is only implemented for Windows".to_string())
}
