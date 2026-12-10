import { describe, expect, it } from "vitest";
import rows from "../../data/catalog/electrical-protection.json";

const sar: Record<string, number> = {"DC_FUSE_HOLDER_RT18": 5, "DC_FUSE_32A": 5, "DC_MCB_2P_32A": 12, "DC_MCB_1P_25A": 6, "DC_MCB_1P_32A": 6, "DC_MCB_1P_63A": 8, "DC_BREAKER_2P_125A": 18, "DC_MCCB_2P_100A": 45, "DC_MCCB_2P_125A": 45, "DC_MCCB_2P_180A": 60, "DC_MCCB_2P_250A": 60, "DC_MCCB_4P_250A": 100, "DC_SPD_2P": 22, "DC_SPD_3P": 25, "DC_SPD_3P_WHITE": 28, "AC_KNIFE_MARBLE_63A": 20, "AC_KNIFE_MARBLE_100A": 30, "AC_KNIFE_2P_32A": 5, "AC_KNIFE_2P_63A": 7, "AC_VOLT_PROT_2P_63A": 22, "AC_VOLT_PROT_2P_100A": 27, "AC_VOLT_PROT_4P_100A": 70, "AC_MCB_4P_63A": 22, "AC_MCB_4P_100A": 30, "AC_CHANGEOVER_1PH_63A": 65, "AC_CHANGEOVER_1PH_100A": 70, "AC_CHANGEOVER_3PH_125A": 90, "AC_MCB_1P_25A": 6, "AC_MCB_1P_32A": 6, "AC_MCB_1P_63A": 6, "AC_MCB_2P_32A": 11, "AC_MCB_2P_125A": 18, "AC_ISOLATOR_2P_63A": 17, "AC_ISOLATOR_2P_63A_W": 18, "AC_ISOLATOR_2P_125A": 26, "AC_CHANGEOVER_2P_125A_2OUT": 30, "DC_CHANGEOVER_2P_125A_2OUT": 33, "DC_FIRE_EXTINGUISHER_BREAKER": 28, "AC_ATS_2P_63A": 22, "AC_ATS_4P_63A": 30, "AC_SPD_2P": 16, "AC_SPD_3P": 21, "AC_SPD_3P_WHITE": 20, "AC_MCB_1P_63A_WIFI": 40, "BOX_DC_1G": 90, "BOX_AC_1G": 90, "BOX_DC_2G": 120, "BOX_DC_3G": 140, "BOX_3G_VOLT": 110, "BOX_HT_8": 13, "BOX_HT_12": 20, "BOX_HT_15": 23, "BOX_HT_18": 27, "BOX_HT_24": 40, "BOX_IP68_24": 65, "MC4_30A_6MM": 2, "MC4_50A_10MM": 3};

describe("protection and box prices are supplied in SAR", () => {
  it.each(Object.entries(sar))("%s has the requested Saudi price", (key, price) => {
    const row = rows.find((r) => r.key === key);
    if (!row) throw new Error(`Missing ${key}`);
    expect(Math.round(row.price * 3.8 * 100) / 100).toBe(price);
  });
});
