package com.fahimzahin.gitscope.persistence;

public class DatabaseException extends RuntimeException {
    private final int status;
    public DatabaseException(int status, String message) {
        super(message);
        this.status = status;
    }
    public int status() { return status; }
}
