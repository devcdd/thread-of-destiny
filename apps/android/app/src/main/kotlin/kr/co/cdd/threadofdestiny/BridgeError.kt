package kr.co.cdd.threadofdestiny

/** 웹의 callNative가 이 메시지로 reject된다. "canceled"와 "denied"는 웹이 따로 알아본다 */
class BridgeError(message: String) : Exception(message)
