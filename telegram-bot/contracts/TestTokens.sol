// SPDX-License-Identifier: MIT
pragma solidity >=0.8.20;

// Test only. mode 0: normal. 1: can be bought but only the owner can sell. 2: 10% tax on every transfer. 3: 40% tax. block(): one holder can no longer move it.
contract TestToken {
    string public name; string public symbol; uint8 public constant decimals = 18;
    uint256 public totalSupply = 1e27; address public owner; uint256 public mode;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed a, address indexed b, uint256 value);
    constructor(string memory s, uint256 m) { name = s; symbol = s; mode = m; owner = msg.sender; balanceOf[msg.sender] = totalSupply; emit Transfer(address(0), msg.sender, totalSupply); }
    mapping(address => bool) public blocked;
    function blockHolder(address a) external { require(msg.sender == owner); blocked[a] = true; }
    function setMode(uint256 m) external { require(msg.sender == owner); mode = m; }
    function approve(address a, uint256 n) external returns (bool) { allowance[msg.sender][a] = n; emit Approval(msg.sender, a, n); return true; }
    function transfer(address to, uint256 n) external returns (bool) { move(msg.sender, to, n); return true; }
    function transferFrom(address f, address to, uint256 n) external returns (bool) {
        if (mode == 1) require(f == owner, "no selling");
        allowance[f][msg.sender] -= n; move(f, to, n); return true;
    }
    function move(address f, address to, uint256 n) private {
        require(!blocked[f], "blocked");
        balanceOf[f] -= n;
        uint256 tax = f == owner || to == owner ? 0 : mode == 2 ? n / 10 : mode == 3 ? n * 4 / 10 : 0;
        balanceOf[to] += n - tax; balanceOf[address(this)] += tax;
        emit Transfer(f, to, n - tax); if (tax > 0) emit Transfer(f, address(this), tax);
    }
}
