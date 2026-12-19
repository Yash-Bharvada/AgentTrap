"""Domain exceptions for AgentTrap."""


class AgentTrapError(Exception):
    """Base domain exception."""

    def __init__(self, message: str, code: str = "agenttrap_error", status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class NotFoundError(AgentTrapError):
    """Raised when a requested entity does not exist."""

    def __init__(self, message: str, code: str = "not_found") -> None:
        super().__init__(message=message, code=code, status_code=404)


class ValidationError(AgentTrapError):
    """Raised on domain validation failure."""

    def __init__(self, message: str, code: str = "validation_error") -> None:
        super().__init__(message=message, code=code, status_code=422)


class SecurityControlError(AgentTrapError):
    """Raised when an operation violates SSRF, authorization, or security controls."""

    def __init__(self, message: str, code: str = "security_control_blocked") -> None:
        super().__init__(message=message, code=code, status_code=403)


class RateLimitError(AgentTrapError):
    """Raised when rate limiting prevents further execution."""

    def __init__(self, message: str = "Rate limit exceeded", code: str = "rate_limit_exceeded") -> None:
        super().__init__(message=message, code=code, status_code=429)


class AdapterExecutionError(AgentTrapError):
    """Raised when an agent adapter fails during connection or execution."""

    def __init__(self, message: str, code: str = "adapter_error") -> None:
        super().__init__(message=message, code=code, status_code=502)
