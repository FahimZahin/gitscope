package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.DeveloperProfile;
import com.fahimzahin.gitscope.service.GitHubProfileService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/users")
public class GitHubProfileController {

    private final GitHubProfileService profileService;

    public GitHubProfileController(
            GitHubProfileService profileService
    ) {
        this.profileService = profileService;
    }

    @GetMapping("/{username}")
    public ResponseEntity<DeveloperProfile> getProfile(
            @PathVariable("username") String username
    ) {

        DeveloperProfile profile =
                profileService.getProfile(username);

        return ResponseEntity.ok(profile);
    }
}