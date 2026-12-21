# 超级机器人大战F完结篇 PS1 战斗模拟器

基于 PlayStation 版《スーパーロボット大戦F完結編》战斗公式与原始数据的网页模拟器。

## 数据

- `src/data/units.json`：458 台机体
- `src/data/weapons.json`：995 件武装
- `src/data/pilots.json`：318 名机师
- `src/data/systems.json`：地形、改造、精神、零件、屏障与 3 组实机验证用例

## 开发

```bash
npm install
npm test
npm run dev
npm run build
```

验证用例期望伤害：

- `amuro_f91_vs_quin_mantha` → 6786
- `dc_zaku3_vs_nu_gundam` → 5169
- `shinji_eva01_vs_asshimar` → 4605 (ROM ÷100; 第三避難所 capture 4606 ±1)
