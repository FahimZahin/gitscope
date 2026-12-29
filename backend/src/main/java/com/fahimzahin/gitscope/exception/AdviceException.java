package com.fahimzahin.gitscope.exception;

public class AdviceException extends RuntimeException {
    private final int status;
    public AdviceException(int status, String message) {
        super(message);
        this.status = status;
    }
    public int status() { return status; }
}
