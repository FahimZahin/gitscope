package com.fahimzahin.gitscope.exception;

public class ContributionApiException extends RuntimeException {
    private final int status;

    public ContributionApiException(int status, String message) {
        super(message);
        this.status = status;
    }

    public int getStatus() {
        return status;
    }
}
