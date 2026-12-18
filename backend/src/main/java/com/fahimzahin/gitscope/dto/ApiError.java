package com.fahimzahin.gitscope.dto;

public record ApiError(
        int status,
        String message,
        String timestamp
) {}