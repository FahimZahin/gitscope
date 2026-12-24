package com.fahimzahin.gitscope.controller;

import com.fahimzahin.gitscope.dto.ContributionCalendar;
import com.fahimzahin.gitscope.service.GitHubContributionService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/github/users")
public class GitHubContributionController {
    private final GitHubContributionService service;

    public GitHubContributionController(GitHubContributionService service) {
        this.service = service;
    }

    @GetMapping("/{username}/contributions")
    public ContributionCalendar getContributions(@PathVariable("username") String username) {
        return service.getContributions(username);
    }
}
