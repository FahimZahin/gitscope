package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.CommitActivity;
import com.fahimzahin.gitscope.service.GitHubCommitActivityService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/users")
public class GitHubCommitActivityController {
    private final GitHubCommitActivityService service;

    public GitHubCommitActivityController(GitHubCommitActivityService service) {
        this.service = service;
    }

    @GetMapping("/{username}/commit-activity")
    public CommitActivity getActivity(@PathVariable("username") String username) {
        return service.getActivity(username);
    }
}
