import { describe, it, expect, vi } from 'vitest'
import { resolveStock, deductSescimStock, restoreSescimStock } from '../product-stock'

describe('resolveStock - Merkezi Stok Motoru Testleri', () => {
  it('Normal stoklu üründe stok_durumu ve adedi doğru çözmelidir', () => {
    const res = resolveStock({
      stok_durumu: 'stokta',
      stok_adedi: 10,
      kritik_stok: 3
    })
    expect(res.durum).toBe('stokta')
    expect(res.canOrder).toBe(true)
    expect(res.isTukendi).toBe(false)
    expect(res.isKritik).toBe(false)
    expect(res.adet).toBe(10)
    expect(res.badgeLabel).toBe('Stokta (10 Adet)')
  })

  it('Durumu stokta olsa bile adedi 0 ise otomatik tükendi saymalıdır', () => {
    const res = resolveStock({
      stok_durumu: 'stokta',
      stok_adedi: 0,
    })
    expect(res.durum).toBe('tukendi')
    expect(res.canOrder).toBe(false)
    expect(res.isTukendi).toBe(true)
    expect(res.badgeLabel).toBe('Tükendi')
  })

  it('stok_durumu tukendi olarak işaretlenmişse adet ne olursa olsun tükenmiş olmalıdır', () => {
    const res = resolveStock({
      stok_durumu: 'tukendi',
      stok_adedi: 5,
    })
    expect(res.durum).toBe('tukendi')
    expect(res.canOrder).toBe(false)
    expect(res.badgeLabel).toBe('Tükendi')
  })

  it('Siparişe göre ürünlerde adet 0 olsa dahi sipariş verilebilir olmalıdır', () => {
    const res = resolveStock({
      stok_durumu: 'siparise_gore',
      stok_adedi: 0,
    })
    expect(res.durum).toBe('siparise_gore')
    expect(res.canOrder).toBe(true)
    expect(res.isTukendi).toBe(false)
    expect(res.badgeLabel).toBe('Siparişe Göre')
  })

  it('Kritik stok eşiğindeki ürünlerde "Son X Adet" uyarısı vermelidir', () => {
    const res = resolveStock({
      stok_durumu: 'stokta',
      stok_adedi: 2,
      kritik_stok: 4
    })
    expect(res.durum).toBe('stokta')
    expect(res.isKritik).toBe(true)
    expect(res.badgeLabel).toBe('Son 2 Adet')
  })

  it('stok_miktari kolonu fallback olarak kullanıldığında doğru çalışmalıdır', () => {
    const res = resolveStock({
      stok_durumu: 'stokta',
      stok_miktari: 7,
    })
    expect(res.durum).toBe('stokta')
    expect(res.adet).toBe(7)
    expect(res.canOrder).toBe(true)
  })

  it('Sescim özel stoğu girildiğinde Akdağ stoğunu ezmeli ve geçerli olmalıdır', () => {
    const res = resolveStock({
      stok_durumu: 'stokta',
      stok_adedi: 50, // Akdağ
      sescim_stok: 3,  // Sescim ayrılmış
      kritik_stok: 5
    })
    expect(res.adet).toBe(3)
    expect(res.isKritik).toBe(true)
    expect(res.badgeLabel).toBe('Son 3 Adet')
  })

  it('Sescim özel stoğu 0 yapıldığında Akdağ stoğu olsa bile tükenmiş saymalıdır', () => {
    const res = resolveStock({
      stok_durumu: 'stokta',
      stok_adedi: 20, // Akdağ'da var
      sescim_stok: 0,  // Sescim'de bitti
    })
    expect(res.durum).toBe('tukendi')
    expect(res.canOrder).toBe(false)
    expect(res.badgeLabel).toBe('Tükendi')
  })

  it('Sescim özel stoğu girilmediğinde (null veya boş string) doğrudan Akdağ stoğunu baz almalıdır', () => {
    const resNull = resolveStock({
      stok_durumu: 'stokta',
      stok_adedi: 8,
      sescim_stok: null,
      sescim_stok_durumu: null
    })
    expect(resNull.durum).toBe('stokta')
    expect(resNull.adet).toBe(8)
    expect(resNull.canOrder).toBe(true)

    const resEmpty = resolveStock({
      stok_durumu: 'siparise_gore',
      stok_adedi: 0,
      sescim_stok: '' as any,
      sescim_stok_durumu: ''
    })
    expect(resEmpty.durum).toBe('siparise_gore')
    expect(resEmpty.adet).toBe(0)
    expect(resEmpty.canOrder).toBe(true)
    expect(resEmpty.isTukendi).toBe(false)
  })
})

function createMockSescimDb(row: any, options?: { rpcError?: any; writeError?: any }) {
  const upsertSpy = vi.fn().mockResolvedValue({ error: options?.writeError ?? null })
  const updateEqSpy = vi.fn().mockResolvedValue({ error: options?.writeError ?? null })
  const updateSpy = vi.fn().mockReturnValue({ eq: updateEqSpy })
  const rpcSpy = vi.fn().mockResolvedValue({ error: options?.rpcError ?? null })

  const db = {
    rpc: rpcSpy,
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data: row, error: null }),
        }),
      }),
      upsert: upsertSpy,
      update: updateSpy,
    }),
  }

  return { db, rpcSpy, upsertSpy, updateSpy, updateEqSpy }
}

function createMockAkdagDb(options?: {
  rpcError?: any
  productRow?: any
  selectError?: any
  updateError?: any
}) {
  const rpcSpy = vi.fn().mockResolvedValue({ error: options?.rpcError ?? null })
  const updateEqSpy = vi.fn().mockResolvedValue({ error: options?.updateError ?? null })
  const updateSpy = vi.fn().mockReturnValue({ eq: updateEqSpy })

  const db = {
    rpc: rpcSpy,
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({
            data: options?.productRow ?? { stok_adedi: 10, stok_durumu: 'stokta' },
            error: options?.selectError ?? null,
          }),
        }),
      }),
      update: updateSpy,
    }),
  }

  return { db, rpcSpy, updateSpy, updateEqSpy }
}

describe('deductSescimStock & restoreSescimStock - Akıllı Ortak/Özel Stok', () => {
  it('Özel Sescim stoğu varsa yalnızca Sescim stoğunu düşer, Akdağ stoğuna dokunmaz', async () => {
    const sescim = createMockSescimDb({ urun_id: 'u1', sescim_stok: 5, sescim_stok_durumu: 'stokta' })
    const akdag = createMockAkdagDb()

    await deductSescimStock(sescim.db, { id: 'u1' }, 2, 'SC-1001', akdag.db)

    expect(sescim.rpcSpy).toHaveBeenCalledWith('deduct_sescim_stock', { p_urun_id: 'u1', p_adet: 2 })
    expect(akdag.rpcSpy).not.toHaveBeenCalled()
    expect(akdag.updateSpy).not.toHaveBeenCalled()
  })

  it('Özel Sescim stoğu siparise_gore ise adet 0 olsa bile durumu tukendi yapmaz', async () => {
    const sescim = createMockSescimDb({ urun_id: 'u1', sescim_stok: 1, sescim_stok_durumu: 'siparise_gore' })
    const akdag = createMockAkdagDb()

    await deductSescimStock(sescim.db, { id: 'u1' }, 1, 'SC-1002', akdag.db)

    expect(sescim.rpcSpy).not.toHaveBeenCalled()
    expect(sescim.upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        urun_id: 'u1',
        sescim_stok: 0,
        sescim_stok_durumu: 'siparise_gore',
      }),
      { onConflict: 'urun_id' }
    )
    expect(akdag.rpcSpy).not.toHaveBeenCalled()
  })

  it('Ortak stokta (sescim_stok === null) Akdağ RPC fonksiyonunu referansNo ile çağırır', async () => {
    const sescim = createMockSescimDb({ urun_id: 'u2', sescim_stok: null, sescim_stok_durumu: null })
    const akdag = createMockAkdagDb()

    await deductSescimStock(sescim.db, { id: 'u2' }, 3, 'SC-2026-99', akdag.db)

    expect(akdag.rpcSpy).toHaveBeenCalledWith('apply_stock_change', {
      p_urun_id: 'u2',
      p_delta: -3,
      p_kaynak: 'sescim_online',
      p_referans_no: 'SC-2026-99',
      p_aciklama: 'Sescim.com Online Satış (Ortak Stok)',
      p_user_id: null,
    })
    expect(sescim.upsertSpy).not.toHaveBeenCalled()
  })

  it('Ortak stokta Akdağ RPC gerçek bir hata verirse sessizce yutmaz, hata fırlatır', async () => {
    const sescim = createMockSescimDb(null)
    const akdag = createMockAkdagDb({
      rpcError: { code: '08006', message: 'connection failure' },
    })

    await expect(
      deductSescimStock(sescim.db, { id: 'u3' }, 1, 'SC-ERR-1', akdag.db)
    ).rejects.toThrow('Akdağ stok RPC hatası')
    expect(akdag.updateSpy).not.toHaveBeenCalled()
  })

  it('Ortak stokta RPC henüz kurulmadıysa (PGRST202) fallback çalışır ve update hatasını fırlatır', async () => {
    const sescim = createMockSescimDb(null)
    const akdagOk = createMockAkdagDb({
      rpcError: { code: 'PGRST202', message: 'Could not find the function' },
      productRow: { stok_adedi: 10, stok_durumu: 'stokta' },
    })

    await deductSescimStock(sescim.db, { id: 'u4' }, 4, 'SC-FB-1', akdagOk.db)
    expect(akdagOk.updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ stok_adedi: 6, stok_durumu: 'stokta' })
    )

    const akdagFail = createMockAkdagDb({
      rpcError: { code: 'PGRST202', message: 'Could not find the function' },
      productRow: { stok_adedi: 10, stok_durumu: 'stokta' },
      updateError: { message: 'permission denied' },
    })

    await expect(
      deductSescimStock(sescim.db, { id: 'u4' }, 4, 'SC-FB-2', akdagFail.db)
    ).rejects.toThrow('Akdağ stok güncelleme hatası')
  })

  it('restoreSescimStock özel stok string olarak gelse bile Sescim stoğuna iade eder', async () => {
    const sescim = createMockSescimDb({ sescim_stok: '4', sescim_stok_durumu: 'tukendi' })
    const akdag = createMockAkdagDb()

    await restoreSescimStock(sescim.db, 'u5', 2, 'SC-RET-1', akdag.db)

    expect(sescim.updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({ sescim_stok: 6, sescim_stok_durumu: 'stokta' })
    )
    expect(akdag.rpcSpy).not.toHaveBeenCalled()
  })

  it('restoreSescimStock ortak stokta Akdağ RPC fonksiyonunu referansNo ile çağırır', async () => {
    const sescim = createMockSescimDb({ sescim_stok: null, sescim_stok_durumu: null })
    const akdag = createMockAkdagDb()

    await restoreSescimStock(sescim.db, 'u6', 2, 'SC-RET-2', akdag.db)

    expect(akdag.rpcSpy).toHaveBeenCalledWith('apply_stock_change', {
      p_urun_id: 'u6',
      p_delta: 2,
      p_kaynak: 'iade_iptal',
      p_referans_no: 'SC-RET-2',
      p_aciklama: 'Sescim.com Sipariş İptali / İade (Ortak Stok)',
      p_user_id: null,
    })
  })
})
