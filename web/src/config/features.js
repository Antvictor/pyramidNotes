// 产品能力开关。
// 付费/会员暂时不开放：保留全部 license/trial/付费 UI 代码，仅用开关关闭。
// 后续要恢复付费时，把这里改成 true 即可（App 门控、/paywall 路由、设置页 License 区块会一起恢复）。
export const MONETIZATION_ENABLED = false;
