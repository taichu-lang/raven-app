# Android 键盘避让与 edge-to-edge 踩坑记录

本项目使用 Expo SDK 58 / RN 0.88 / react-native-keyboard-controller 1.22.x。本文记录聊天输入框被软键盘遮挡问题的完整排查过程、根因和最终方案,供后续同类问题定位参考。

## TL;DR(结论先行)

- **SDK 54 起 Android 默认 edge-to-edge,窗口不再随键盘收缩,键盘直接盖在窗口上**(与 iOS 一致)。
- 因此 `app.json` 的 `android.softwareKeyboardLayoutMode`(pan/resize)**对布局已无实质作用**,不要在这上面排查。
- Android 的键盘避让**必须在 JS 层做**:本项目统一使用 `react-native-keyboard-controller` 的 `KeyboardAvoidingView`(不是 RN 内置的那个)。
- RN 内置 `KeyboardAvoidingView` 在 Android 传 `behavior={undefined}` 等于**什么都不做**——这是旧的"Android 靠窗口 resize"时代的写法,edge-to-edge 下已失效。

## 现象演化与误诊过程

| 阶段 | 配置 | 现象 | 当时判断 |
| --- | --- | --- | --- |
| 1 | `softwareKeyboardLayoutMode: "pan"` | 键盘弹出后输入框可见,但盖住下方 footActions(模型/技能选择、发送按钮) | 误以为是 pan/resize 配置问题,改回默认 `resize` |
| 2 | 默认 `resize` + RN 内置 KAV(Android `behavior={undefined}`) | **整个 ChatComposer 被键盘盖住** | 才发现窗口根本没 resize → 定位到真正的根因 |

**教训:第 2 阶段的"更糟"反而是关键线索**——如果 resize 有效,composer 一定会被推上去;纹丝不动说明窗口收缩机制完全没生效,问题不在 pan/resize 二选一上。

## 根因

1. **Edge-to-edge 强制启用**。Expo SDK 54 起所有项目默认开启,SDK 58 无法通过 `edgeToEdgeEnabled` 关闭;Android 16 系统层面彻底移除 opt-out。edge-to-edge 下 Android 键盘行为与 iOS 一致:键盘悬浮覆盖窗口,窗口高度不变。
2. 所以官方文档 `keyboard-handling` 指南里"Android 只需包一层 `KeyboardAvoidingView`(behavior 传 undefined)、靠窗口自动 resize"的写法**仅适用于旧的 resize 时代**。
3. RN 内置 `KeyboardAvoidingView` 在 `behavior={undefined}` 时不做任何避让;edge-to-edge 下 Android 也必须显式启用避让逻辑。Expo 官方建议:用 `KeyboardAvoidingView`,"ideally `react-native-keyboard-controller`"。

## 当前方案

依赖:`react-native-keyboard-controller`(Expo 官方推荐库,已包含在 Expo Go 中),由 `bunx expo install` 安装。

三处配合,缺一不可:

1. **[_layout.tsx](../src/app/_layout.tsx)** — 应用根节点包 `KeyboardProvider`(库的避让组件都依赖它):

   ```tsx
   import { KeyboardProvider } from "react-native-keyboard-controller";

   <GestureHandlerRootView style={{ flex: 1 }}>
     <KeyboardProvider>
       {/* ... */}
     </KeyboardProvider>
   </GestureHandlerRootView>
   ```

2. **每个带输入框的屏幕**([index.tsx](../src/app/index.tsx)、[chat/[id].tsx](../src/app/chat/%5Bid%5D.tsx)) — 用库的 `KeyboardAvoidingView` 包住屏幕:

   ```tsx
   import { KeyboardAvoidingView } from "react-native-keyboard-controller";

   // iOS 原生 header 44pt,Android 56dp
   const HEADER_HEIGHT = Platform.OS === "ios" ? 44 : 56;

   <KeyboardAvoidingView
     style={{ flex: 1 }}
     behavior="padding"                            // 两个平台统一,库推荐用于 flex 布局
     keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
   >
   ```

3. **app.json 保持默认 `resize`**。不要改回 `pan`:`pan` 会让窗口平移,与库的避让叠加造成**双重上移**。

## 键盘 ↔ 面板互换(composer 弹出层的标准交互)

**现象**:输入框聚焦(键盘弹出)时点 composer 的 select,bottom sheet 在键盘后面弹起被盖住。

**标准模式**(ChatGPT/Claude/Telegram 等 app 的通用做法):底部区域同一时刻只容纳「键盘」或「面板」之一,二者永不叠加:

1. **打开面板的手势同时收起键盘**(本次修复:`Select` 的 `onOpenChange` 打开时调 `KeyboardController.dismiss()`,见 [model-select.tsx](../src/components/composer/model-select.tsx) / [skill-select.tsx](../src/components/composer/skill-select.tsx));
2. 面板锚定底部、高度≈键盘高度,snap point 取 45% 左右,视觉量感与键盘相当,composer 的下落被遮罩渐显掩盖,看不出布局抖动;
3. **关闭面板不自动回焦**——自动回焦容易与面板关闭动画打架,是公认反模式;用户想输入时自己点输入框。

**进阶变体(零抖动的"真锚定"方案,暂未采用)**:把面板渲染在 `KeyboardAvoidingView` 内、composer 下方的常规布局流里,高度用 `useReanimatedKeyboardAnimation` 的 progress 逐帧驱动(`panelHeight * (1 - progress)`),键盘收回的同时面板等高升起,composer 全程纹丝不动(Telegram 附件面板的原生做法)。代价是不能再用 heroui 的 Select,需要自绘面板 UI。

## 排查清单(遇到键盘遮挡时按序检查)

1. `KeyboardProvider` 是否包在应用根部?
2. 屏幕用的是**库的** `KeyboardAvoidingView` 还是 RN 内置的?(import 来源要写对,两者同名但行为不同)
3. Android 是否传了非 `undefined` 的 `behavior`?(内置组件传 `undefined` = 无避让)
4. `keyboardVerticalOffset` 是否约等于「状态栏 + 头部高度」?偏小 → composer 顶得不够;偏大 → 键盘上方缝隙过大。库还提供 `automaticOffset` 属性可自动探测,当前未启用。
5. 改过 `app.json` 的 android 字段(含 `softwareKeyboardLayoutMode`)→ **必须重建原生工程**才生效(`npx expo run:android` 或 `bunx eas build`),Metro 热重载无效,Expo Go 中也不适用。
6. 新增带原生代码的依赖 → 同样必须重建 dev client。

## 已知瑕疵与注意事项

- **键盘弹出时底部多一条缝隙**:屏幕根容器上的 `paddingBottom: insets.bottom` 在键盘打开时不会自动移除,键盘上方会多出约 20-40px 空隙。如需消除,可用库的键盘状态 hook(如 `useKeyboardAnimation`)在键盘弹出时把根容器这段 padding 置 0。(安全区 inset 统一放在屏幕根容器而非 composer 包装层:后续在 composer 下方新增内容不会把 inset padding 夹在屏幕中间,这个修复点也只有一处。)
- 键盘弹出有跟随动画(库基于原生 `WindowInsetsAnimation`),如果动画卡顿,检查 reanimated 是否为 native 模式(babel 插件 `react-native-worklets/plugin`)。
- 每次怀疑键盘行为异常时,先确认运行环境是 Expo Go 还是 dev client——两者键盘相关行为可能不同(Expo Go 恒为 edge-to-edge)。

## 参考

- Expo 键盘处理指南: https://docs.expo.dev/guides/keyboard-handling.md
- Expo edge-to-edge 变更博客(键盘行为变化的官方说明): https://expo.dev/blog/edge-to-edge-display-now-streamlined-for-android
- react-native-keyboard-controller 文档: https://kirillzyusko.github.io/react-native-keyboard-controller/
- Expo SDK 页(确认该库为官方推荐): https://docs.expo.dev/versions/latest/sdk/keyboard-controller.md
