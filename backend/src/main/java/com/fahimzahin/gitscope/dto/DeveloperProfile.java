package com.fahimzahin.gitscope.dto;

public record DeveloperProfile(

        String username,

        String name,

        String bio,

        String location,

        String company,

        String blog,

        String avatarUrl,

        String profileUrl,

        int publicRepos,

        int publicGists,

        int followers,

        int following,

        String createdAt,

        String updatedAt

) {}