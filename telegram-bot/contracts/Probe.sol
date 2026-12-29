// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20;

interface IW { function deposit() external payable; function balanceOf(address) external view returns (uint256); }
interface IV2 { function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256, uint256, address[] calldata, address, uint256) external; }
interface IV3 {
    struct P { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }
    function exactInputSingle(P calldata) external payable returns (uint256);
}

/// Never deployed. It is only ever run with eth_call: the constructor buys a token and sells it straight back,
/// then returns (stage, tokens received, WETH returned). Stage 0: could not buy. 1: could not sell. 2: both worked.
contract Probe {
    constructor(address weth, address token, address router, uint24 fee) payable {
        uint256 stage; uint256 got; uint256 back;
        IW(weth).deposit{value: msg.value}();
        if (approve(weth, router, msg.value) && swap(router, fee, weth, token, msg.value)) {
            got = IW(token).balanceOf(address(this));
            if (got > 0) {
                stage = 1;
                uint256 before = IW(weth).balanceOf(address(this));
                if (approve(token, router, got) && swap(router, fee, token, weth, got)) {
                    back = IW(weth).balanceOf(address(this)) - before;
                    if (back > 0) stage = 2;
                }
            }
        }
        bytes memory r = abi.encode(stage, got, back);
        assembly { return(add(r, 32), mload(r)) }
    }

    // Some tokens return nothing from approve, so the call is made by hand.
    function approve(address t, address to, uint256 n) private returns (bool ok) {
        (ok, ) = t.call(abi.encodeWithSignature("approve(address,uint256)", to, n));
    }

    function swap(address router, uint24 fee, address a, address b, uint256 n) private returns (bool ok) {
        if (fee == 0) {
            address[] memory p = new address[](2);
            (p[0], p[1]) = (a, b);
            (ok, ) = router.call(abi.encodeCall(IV2.swapExactTokensForTokensSupportingFeeOnTransferTokens, (n, 0, p, address(this), block.timestamp)));
        } else {
            (ok, ) = router.call(abi.encodeCall(IV3.exactInputSingle, (IV3.P(a, b, fee, address(this), n, 0, 0))));
        }
    }
}
